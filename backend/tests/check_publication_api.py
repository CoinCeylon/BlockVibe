
from pathlib import Path
from uuid import uuid4

import runpy
import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1"

DRAFT_TENDER_ID = (
    "88690db3-29af-46a0-a518-478c3241b44e"
)

CANCELLED_TENDER_ID = (
    "de606301-49ad-4ceb-b2ac-38e636e6c0b1"
)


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

        def url(tender_id):

            return (
                f"{BASE_URL}/tenders/"
                f"{tender_id}/publication"
            )

        try:

            print("=" * 60)
            print("FAIRTENDER PUBLICATION API TESTS")
            print("=" * 60)

            for role in ("buyer", "supplier", "auditor"):

                sessions[role] = login(client, role)

                organizations[role] = get_organization(
                    client,
                    sessions[role],
                    role,
                )

                scoped[role] = {
                    **sessions[role],
                    "X-Organization-ID":
                        organizations[role],
                }

            # TEST 1: Anonymous access.

            response = client.get(
                url(DRAFT_TENDER_ID),
                headers={
                    "X-Organization-ID":
                        organizations["buyer"],
                },
            )

            verify(
                "Unauthenticated access rejected",
                response.status_code == 401,
            )

            # TESTS 2 and 3: Role restrictions.

            for role in ("supplier", "auditor"):

                response = client.get(
                    url(DRAFT_TENDER_ID),
                    headers=scoped[role],
                )

                verify(
                    f"{role} access rejected",
                    response.status_code == 403,
                )

            # TEST 4: Organization spoofing.

            response = client.get(
                url(DRAFT_TENDER_ID),
                headers={
                    **sessions["buyer"],
                    "X-Organization-ID":
                        organizations["supplier"],
                },
            )

            verify(
                "Organization spoofing rejected",
                response.status_code == 403,
            )

            # TEST 5: Authorized buyer access.

            response = client.get(
                url(DRAFT_TENDER_ID),
                headers=scoped["buyer"],
            )

            verify(
                "Buyer publication status accessible",
                response.status_code == 200,
            )

            data = response.json()

            # TEST 6: Correct draft state.

            expected_state = (
                "EXPIRED"
                if data["deadline_passed"]
                else "NOT_STARTED"
            )

            verify(
                "Uncommitted draft state correct",
                (
                    data["tender_id"] == DRAFT_TENDER_ID
                    and data["tender_status"] == "draft"
                    and data["publication_state"]
                    == expected_state
                ),
            )

            print()
            print("Draft publication state:",
                  data["publication_state"])
            print("Rule version:", data["rule_version"])
            print("Deadline passed:", data["deadline_passed"])

            # TEST 7: No fabricated blockchain records.

            verify(
                "Uncommitted draft has no blockchain evidence",
                (
                    data["rule_commitment"] is None
                    and data["operation_id"] is None
                    and data["operation_state"] is None
                    and data["anchor_status"] is None
                    and data["cardano_tx_id"] is None
                    and data["confirmations"] == 0
                    and data["published_at"] is None
                ),
            )

            # TEST 8: Response confidentiality.

            verify(
                "Private commitment fields excluded",
                (
                    "private_salt" not in data
                    and "payload" not in data
                ),
            )

            # TEST 9: Private response caching.

            verify(
                "Private response caching disabled",
                response.headers.get("Cache-Control")
                == "no-store",
            )

            # TEST 10: Cancelled tender.

            response = client.get(
                url(CANCELLED_TENDER_ID),
                headers=scoped["buyer"],
            )

            verify(
                "Cancelled tender state correct",
                (
                    response.status_code == 200
                    and response.json()["publication_state"]
                    == "CANCELLED"
                ),
            )

            # TEST 11: Unknown tender.

            response = client.get(
                url(uuid4()),
                headers=scoped["buyer"],
            )

            verify(
                "Unknown tender rejected",
                response.status_code == 404,
            )

            # TEST 12: Invalid UUID.

            response = client.get(
                url("invalid-uuid"),
                headers=scoped["buyer"],
            )

            verify(
                "Invalid tender UUID rejected",
                response.status_code == 422,
            )

            assert passed == 12

            print()
            print("=" * 60)
            print("FINAL PUBLICATION API SUMMARY")
            print("=" * 60)

            print("Tests passed:", passed)
            print("Tests failed: 0")
            print("Buyer authorization: Verified")
            print("Draft publication state: Verified")
            print("Cancelled publication state: Verified")
            print("Private field protection: Verified")
            print("All publication status API tests passed.")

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
