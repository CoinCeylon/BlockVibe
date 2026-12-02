
from datetime import datetime, timedelta, timezone
from getpass import getpass
from uuid import uuid4

import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1"


ACCOUNTS = {
    "buyer": "fairtender.buyer@example.com",
    "supplier": "fairtender.supplier@example.com",
    "auditor": "fairtender.auditor@example.com",
}


def login(client, role):

    email = ACCOUNTS[role]

    password = getpass(
        f"Password for {email}: "
    )

    response = client.post(
        f"{BASE_URL}/auth/login",
        json={
            "email": email,
            "password": password,
        },
    )

    assert response.status_code == 200, (
        f"{role} login failed: "
        f"{response.status_code}"
    )

    headers = {
        "Authorization": (
            f"Bearer "
            f"{response.json()['access_token']}"
        )
    }

    return headers


def get_organization(client, headers, role):

    response = client.get(
        f"{BASE_URL}/auth/me",
        headers=headers,
    )

    assert response.status_code == 200

    user = response.json()

    assert not user["onboarding_required"]

    memberships = user["memberships"]

    assert len(memberships) == 1

    membership = memberships[0]

    assert membership["role"] == role

    return membership["organization_id"]


def run_tests():

    passed = 0

    sessions = {}

    organizations = {}

    scoped_headers = {}

    with httpx.Client(timeout=30.0) as client:

        def verify(label, condition):

            nonlocal passed

            assert condition, label

            passed += 1

            print(f"[PASS {passed:02d}] {label}")

        try:

            print("=" * 60)
            print("FAIRTENDER TENDER MANAGEMENT TESTS")
            print("=" * 60)

            # Authenticate all three test accounts.

            for role in ACCOUNTS:

                sessions[role] = login(
                    client,
                    role,
                )

                organizations[role] = get_organization(
                    client,
                    sessions[role],
                    role,
                )

                scoped_headers[role] = {
                    **sessions[role],
                    "X-Organization-ID": (
                        organizations[role]
                    ),
                }

                print(
                    f"[VERIFIED] {role} account"
                )

            assert (
                organizations["buyer"]
                == organizations["auditor"]
            )

            assert (
                organizations["supplier"]
                != organizations["buyer"]
            )

            payload = {
                "title": (
                    "FairTender Demo Laptop Procurement "
                    + uuid4().hex[:8]
                ),

                "description": (
                    "Supply 10 laptops for "
                    "a university computer laboratory."
                ),

                "category": "IT Equipment",

                "budget_minor": 250000000,

                "currency": "LKR",

                "submission_deadline": (
                    datetime.now(timezone.utc)
                    + timedelta(days=7)
                ).isoformat(),

                "max_delivery_days": 14,

                "items": [
                    {
                        "product_name": "Laptop",
                        "quantity": 10,

                        "required_specifications": {
                            "min_ram_gb": 16,
                            "min_storage_gb": 512,
                            "storage_type": "SSD",
                        },

                        "min_warranty_months": 24,
                    }
                ],

                "criteria": [
                    {
                        "criterion_type": (
                            "supplier_credential"
                        ),

                        "name": "Business Registration",

                        "parameters": {
                            "credential_type": (
                                "business_registration"
                            ),
                            "require_verified": True,
                        },
                    }
                ],
            }

            # TEST 1: Reject unauthenticated creation.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers={
                    "X-Organization-ID": (
                        organizations["buyer"]
                    )
                },
                json=payload,
            )

            verify(
                "Unauthenticated creation rejected",
                response.status_code == 401,
            )

            # TEST 2: Reject supplier creation.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["supplier"],
                json=payload,
            )

            verify(
                "Supplier tender creation rejected",
                response.status_code == 403,
            )

            # TEST 3: Reject auditor creation.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["auditor"],
                json=payload,
            )

            verify(
                "Auditor tender creation rejected",
                response.status_code == 403,
            )

            # TEST 4: Reject organization injection.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["buyer"],
                json={
                    **payload,
                    "buyer_organization_id": (
                        organizations["supplier"]
                    ),
                },
            )

            verify(
                "Organization injection rejected",
                response.status_code == 422,
            )

            # TEST 5: Reject status injection.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["buyer"],
                json={
                    **payload,
                    "status": "published",
                },
            )

            verify(
                "Status injection rejected",
                response.status_code == 422,
            )

            # TEST 6: Create a real draft tender.

            response = client.post(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["buyer"],
                json=payload,
            )

            verify(
                "Buyer draft creation successful",
                response.status_code == 201,
            )

            tender = response.json()

            tender_id = tender["id"]

            print("Created tender ID:", tender_id)

            print(
                "Tender reference:",
                tender["reference"],
            )

            # TEST 7: Verify protected tender fields.

            verify(
                "Backend-controlled fields verified",
                (
                    tender["status"] == "draft"
                    and tender["buyer_organization_id"]
                    == organizations["buyer"]
                    and tender["rule_commitment"] is None
                    and tender["frozen_bid_set"] is None
                    and tender["published_at"] is None
                    and tender["rule_version"] == 1
                ),
            )

            # TEST 8: Verify items and criteria.

            verify(
                "Tender items and criteria returned",
                (
                    len(tender["items"]) == 1
                    and len(tender["criteria"]) == 1
                    and tender["items"][0]["quantity"] == 10
                    and tender["items"][0]["position"] == 1
                    and tender["criteria"][0]["position"] == 1
                ),
            )

            # TEST 9: Retrieve the created tender.

            response = client.get(
                f"{BASE_URL}/tenders/{tender_id}",
                headers=scoped_headers["buyer"],
            )

            verify(
                "Buyer tender retrieval successful",
                (
                    response.status_code == 200
                    and response.json() == tender
                ),
            )

            # TEST 10: Buyer tender list.

            response = client.get(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["buyer"],
            )

            verify(
                "Created tender appears in buyer list",
                (
                    response.status_code == 200
                    and any(
                        item["id"] == tender_id
                        for item in response.json()
                    )
                ),
            )

            # TEST 11: Supplier cannot read a draft.

            response = client.get(
                f"{BASE_URL}/tenders/{tender_id}",
                headers=scoped_headers["supplier"],
            )

            verify(
                "Supplier draft access denied",
                response.status_code == 404,
            )

            # TEST 12: Draft absent from supplier list.

            response = client.get(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["supplier"],
            )

            verify(
                "Private draft excluded from supplier list",
                (
                    response.status_code == 200
                    and all(
                        item["id"] != tender_id
                        for item in response.json()
                    )
                ),
            )

            # TEST 13: Auditor cannot read unpublished draft.

            response = client.get(
                f"{BASE_URL}/tenders/{tender_id}",
                headers=scoped_headers["auditor"],
            )

            verify(
                "Unpublished draft hidden from auditor",
                response.status_code == 404,
            )

            # TEST 14: Cross-organization context attack.

            response = client.get(
                f"{BASE_URL}/tenders/{tender_id}",
                headers={
                    **sessions["supplier"],
                    "X-Organization-ID": (
                        organizations["buyer"]
                    ),
                },
            )

            verify(
                "Cross-organization context rejected",
                response.status_code == 403,
            )

            # TEST 15: Unknown tender UUID.

            response = client.get(
                f"{BASE_URL}/tenders/{uuid4()}",
                headers=scoped_headers["buyer"],
            )

            verify(
                "Unknown tender rejected",
                response.status_code == 404,
            )

            # TEST 16: Invalid pagination.

            response = client.get(
                f"{BASE_URL}/tenders",
                headers=scoped_headers["buyer"],
                params={"limit": 101},
            )

            verify(
                "Invalid pagination rejected",
                response.status_code == 422,
            )

            assert passed == 16

            print()
            print("=" * 60)
            print("FINAL TENDER MANAGEMENT SUMMARY")
            print("=" * 60)

            print("Tests passed:", passed)
            print("Tests failed: 0")

            print("Tender ID:", tender_id)
            print("Tender status:", tender["status"])
            print("Reference:", tender["reference"])

            print("Database persistence: Verified")
            print("Draft confidentiality: Verified")
            print("Role restrictions: Verified")

            print("All tender management tests passed.")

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
