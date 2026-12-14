
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import runpy
import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1"

DEMO_TENDER_ID = (
    "88690db3-29af-46a0-a518-478c3241b44e"
)

ROLES = ("buyer", "supplier", "auditor")


# Reuse the existing authentication test helpers.

helpers = runpy.run_path(
    str(
        Path(__file__).with_name(
            "check_tender_management.py"
        )
    )
)

login = helpers["login"]

get_organization = helpers["get_organization"]


def run_tests():

    passed = 0

    sessions = {}

    organizations = {}

    scoped = {}

    with httpx.Client(timeout=30.0) as client:

        def verify(label, condition):

            nonlocal passed

            assert condition, label

            passed += 1

            print(f"[PASS {passed:02d}] {label}")

        try:

            print("=" * 60)
            print("FAIRTENDER TENDER UPDATE TESTS")
            print("=" * 60)

            # Authenticate the three existing accounts.

            for role in ROLES:

                sessions[role] = login(
                    client,
                    role,
                )

                organizations[role] = get_organization(
                    client,
                    sessions[role],
                    role,
                )

                scoped[role] = {
                    **sessions[role],
                    "X-Organization-ID": (
                        organizations[role]
                    ),
                }

                print(f"[VERIFIED] {role} account")

            buyer = scoped["buyer"]

            supplier = scoped["supplier"]

            auditor = scoped["auditor"]

            tender_url = (
                f"{BASE_URL}/tenders/{DEMO_TENDER_ID}"
            )

            # Retrieve the existing demo tender.

            response = client.get(
                tender_url,
                headers=buyer,
            )

            assert response.status_code == 200

            original = response.json()

            assert original["status"] == "draft"

            version = original["rule_version"]

            patch = {
                "expected_rule_version": version,
                "budget_minor": 260000000,
                "max_delivery_days": 21,
            }

            # TEST 1: Unauthenticated update.

            response = client.patch(
                tender_url,
                headers={
                    "X-Organization-ID": (
                        organizations["buyer"]
                    )
                },
                json=patch,
            )

            verify(
                "Unauthenticated update rejected",
                response.status_code == 401,
            )

            # TEST 2: Supplier update.

            response = client.patch(
                tender_url,
                headers=supplier,
                json=patch,
            )

            verify(
                "Supplier update rejected",
                response.status_code == 403,
            )

            # TEST 3: Auditor update.

            response = client.patch(
                tender_url,
                headers=auditor,
                json=patch,
            )

            verify(
                "Auditor update rejected",
                response.status_code == 403,
            )

            # TEST 4: Organization spoofing.

            response = client.patch(
                tender_url,
                headers={
                    **sessions["supplier"],
                    "X-Organization-ID": (
                        organizations["buyer"]
                    ),
                },
                json=patch,
            )

            verify(
                "Cross-organization update rejected",
                response.status_code == 403,
            )

            # TEST 5: Status injection.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    **patch,
                    "status": "published",
                },
            )

            verify(
                "Status injection rejected",
                response.status_code == 422,
            )

            # TEST 6: Empty update.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    "expected_rule_version": version,
                },
            )

            verify(
                "Empty update rejected",
                response.status_code == 422,
            )

            # TEST 7: Invalid null field.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    "expected_rule_version": version,
                    "title": None,
                },
            )

            verify(
                "Null title rejected",
                response.status_code == 422,
            )

            # TEST 8: Incorrect revision.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    **patch,
                    "expected_rule_version": version + 1,
                },
            )

            verify(
                "Version conflict rejected",
                response.status_code == 409,
            )

            # Prepare item and criterion updates.
            # Server-controlled IDs are excluded.

            items = [
                {
                    key: value
                    for key, value in item.items()
                    if key not in ("id", "position")
                }
                for item in original["items"]
            ]

            criteria = [
                {
                    key: value
                    for key, value in criterion.items()
                    if key not in ("id", "position")
                }
                for criterion in original["criteria"]
            ]

            assert items
            assert criteria

            items[0]["min_warranty_months"] = 36

            criteria[0]["name"] = (
                "Verified Business Registration"
            )

            # TEST 9: Successful draft update.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    **patch,
                    "submission_deadline": (
                        datetime.now(timezone.utc)
                        + timedelta(days=7)
                    ).isoformat(),
                    "items": items,
                    "criteria": criteria,
                },
            )

            assert response.status_code == 200, (
                f"Update failed: {response.status_code}"
            )

            updated = response.json()

            verify(
                "Draft updated with new revision",
                (
                    updated["status"] == "draft"
                    and updated["rule_version"] == version + 1
                    and updated["budget_minor"] == 260000000
                    and updated["max_delivery_days"] == 21
                    and updated["items"][0][
                        "min_warranty_months"
                    ] == 36
                    and updated["items"][0]["id"]
                    == original["items"][0]["id"]
                    and updated["criteria"][0]["name"]
                    == "Verified Business Registration"
                    and updated["criteria"][0]["id"]
                    == original["criteria"][0]["id"]
                    and updated["rule_commitment"] is None
                ),
            )

            # TEST 10: Database persistence.

            response = client.get(
                tender_url,
                headers=buyer,
            )

            verify(
                "Updated tender persisted",
                (
                    response.status_code == 200
                    and response.json() == updated
                ),
            )

            # TEST 11: Attempt to remove criteria.
            # Also attempt a scalar change to test rollback.

            response = client.patch(
                tender_url,
                headers=buyer,
                json={
                    "expected_rule_version": (
                        updated["rule_version"]
                    ),
                    "budget_minor": 100,
                    "criteria": [],
                },
            )

            verify(
                "Unsupported criterion removal rejected",
                response.status_code == 409,
            )

            # TEST 12: Confirm failed update was rolled back.

            response = client.get(
                tender_url,
                headers=buyer,
            )

            verify(
                "Failed update rolled back",
                (
                    response.status_code == 200
                    and response.json() == updated
                ),
            )

            # TEST 13: Create a separate cancellation fixture.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=buyer,
                json={
                    "title": (
                        "Cancellation Test "
                        + uuid4().hex[:8]
                    ),
                    "description": (
                        "Synthetic draft for cancellation testing."
                    ),
                    "category": "Testing",
                    "budget_minor": 100000,
                    "submission_deadline": (
                        datetime.now(timezone.utc)
                        + timedelta(days=7)
                    ).isoformat(),
                    "items": [
                        {
                            "product_name": "Test item",
                            "quantity": 1,
                        }
                    ],
                },
            )

            verify(
                "Separate cancellation fixture created",
                response.status_code == 201,
            )

            fixture = response.json()

            fixture_id = fixture["id"]

            fixture_url = (
                f"{BASE_URL}/tenders/{fixture_id}"
            )

            print("Cancellation fixture ID:", fixture_id)

            assert fixture_id != DEMO_TENDER_ID

            # TEST 14: Append an item.

            response = client.patch(
                fixture_url,
                headers=buyer,
                json={
                    "expected_rule_version": (
                        fixture["rule_version"]
                    ),
                    "items": [
                        {
                            "product_name": "Test item",
                            "quantity": 1,
                        },
                        {
                            "product_name": "Additional item",
                            "quantity": 2,
                        },
                    ],
                },
            )

            assert response.status_code == 200

            expanded = response.json()

            verify(
                "Additional draft item appended",
                (
                    len(expanded["items"]) == 2
                    and expanded["items"][0]["id"]
                    == fixture["items"][0]["id"]
                    and expanded["items"][1]["position"] == 2
                ),
            )

            cancellation = {
                "expected_rule_version": (
                    expanded["rule_version"]
                ),
                "reason": "Synthetic cancellation test.",
            }

            # TEST 15: Supplier cancellation denied.

            response = client.post(
                f"{fixture_url}/cancel",
                headers=supplier,
                json=cancellation,
            )

            verify(
                "Supplier cancellation rejected",
                response.status_code == 403,
            )

            # TEST 16: Auditor cancellation denied.

            response = client.post(
                f"{fixture_url}/cancel",
                headers=auditor,
                json=cancellation,
            )

            verify(
                "Auditor cancellation rejected",
                response.status_code == 403,
            )

            # TEST 17: Owner cancels the fixture.

            response = client.post(
                f"{fixture_url}/cancel",
                headers=buyer,
                json=cancellation,
            )

            assert response.status_code == 200

            cancelled = response.json()

            verify(
                "Buyer draft cancellation successful",
                (
                    cancelled["status"] == "cancelled"
                    and cancelled["rule_version"]
                    == expanded["rule_version"] + 1
                    and len(cancelled["items"]) == 2
                    and cancelled["published_at"] is None
                    and cancelled["rule_commitment"] is None
                ),
            )

            # TEST 18: Repeated cancellation rejected.

            response = client.post(
                f"{fixture_url}/cancel",
                headers=buyer,
                json={
                    **cancellation,
                    "expected_rule_version": (
                        cancelled["rule_version"]
                    ),
                },
            )

            verify(
                "Repeated cancellation rejected",
                response.status_code == 409,
            )

            # TEST 19: Cancelled tender cannot be edited.

            response = client.patch(
                fixture_url,
                headers=buyer,
                json={
                    "expected_rule_version": (
                        cancelled["rule_version"]
                    ),
                    "title": "Unauthorized reopening",
                },
            )

            verify(
                "Cancelled tender update rejected",
                response.status_code == 409,
            )

            # TEST 20: Cancellation persists and remains private.

            owner_result = client.get(
                fixture_url,
                headers=buyer,
            )

            supplier_result = client.get(
                fixture_url,
                headers=supplier,
            )

            auditor_result = client.get(
                fixture_url,
                headers=auditor,
            )

            verify(
                "Cancelled draft retained and protected",
                (
                    owner_result.status_code == 200
                    and owner_result.json() == cancelled
                    and supplier_result.status_code == 404
                    and auditor_result.status_code == 404
                ),
            )

            assert passed == 20

            print()
            print("=" * 60)
            print("FINAL TENDER UPDATE SUMMARY")
            print("=" * 60)

            print("Tests passed:", passed)
            print("Tests failed: 0")

            print("Main tender ID:", DEMO_TENDER_ID)

            print(
                "Main tender version:",
                updated["rule_version"],
            )

            print("Main tender status: draft")

            print("Cancelled fixture ID:", fixture_id)

            print("Draft editing: Verified")
            print("Version checking: Verified")
            print("Transaction rollback: Verified")
            print("Cancellation: Verified")

            print("All tender update tests passed.")

        finally:

            for role, headers in sessions.items():

                try:

                    response = client.post(
                        f"{BASE_URL}/auth/logout",
                        headers=headers,
                    )

                    print(
                        f"{role} session logout:",
                        response.status_code,
                    )

                except httpx.RequestError:

                    print(
                        f"{role} logout could not be verified."
                    )


if __name__ == "__main__":

    run_tests()
