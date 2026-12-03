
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

ROLES = ("buyer", "supplier", "auditor")


# Reuse existing authentication helpers.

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

    quotation_url = f"{BASE_URL}/quotations"

    unknown_quotation_url = (
        f"{quotation_url}/{uuid4()}"
    )

    with httpx.Client(timeout=30.0) as client:

        def verify(label, condition):

            nonlocal passed

            assert condition, label

            passed += 1

            print(f"[PASS {passed:02d}] {label}")

        try:

            print("=" * 60)
            print("FAIRTENDER QUOTATION MANAGEMENT TESTS")
            print("=" * 60)

            # Authenticate all existing development users.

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
                    "X-Organization-ID": organizations[role],
                }

                print(f"[VERIFIED] {role} account")

            supplier = scoped["supplier"]

            draft_payload = {
                "tender_id": DRAFT_TENDER_ID,
            }

            # ==========================================
            # PART 1: UNAUTHENTICATED ACCESS
            # ==========================================

            anonymous = {
                "X-Organization-ID": (
                    organizations["supplier"]
                ),
            }

            response = client.post(
                quotation_url,
                headers=anonymous,
                json=draft_payload,
            )

            verify(
                "Unauthenticated creation rejected",
                response.status_code == 401,
            )

            response = client.get(
                quotation_url,
                headers=anonymous,
            )

            verify(
                "Unauthenticated listing rejected",
                response.status_code == 401,
            )

            response = client.get(
                unknown_quotation_url,
                headers=anonymous,
            )

            verify(
                "Unauthenticated retrieval rejected",
                response.status_code == 401,
            )

            # ==========================================
            # PART 2: BUYER AND AUDITOR RESTRICTIONS
            # ==========================================

            for role in ("buyer", "auditor"):

                response = client.post(
                    quotation_url,
                    headers=scoped[role],
                    json=draft_payload,
                )

                verify(
                    f"{role} quotation creation rejected",
                    response.status_code == 403,
                )

                response = client.get(
                    quotation_url,
                    headers=scoped[role],
                )

                verify(
                    f"{role} quotation listing rejected",
                    response.status_code == 403,
                )

                response = client.get(
                    unknown_quotation_url,
                    headers=scoped[role],
                )

                verify(
                    f"{role} quotation retrieval rejected",
                    response.status_code == 403,
                )

            # ==========================================
            # PART 3: ORGANIZATION SPOOFING
            # ==========================================

            spoofed_headers = {
                **sessions["supplier"],
                "X-Organization-ID": (
                    organizations["buyer"]
                ),
            }

            response = client.get(
                quotation_url,
                headers=spoofed_headers,
            )

            verify(
                "Cross-organization context rejected",
                response.status_code == 403,
            )

            # ==========================================
            # PART 4: TENDER AVAILABILITY
            # ==========================================

            response = client.post(
                quotation_url,
                headers=supplier,
                json=draft_payload,
            )

            verify(
                "Unpublished tender quotation rejected",
                response.status_code == 404,
            )

            response = client.post(
                quotation_url,
                headers=supplier,
                json={
                    "tender_id": CANCELLED_TENDER_ID,
                },
            )

            verify(
                "Cancelled tender quotation rejected",
                response.status_code == 404,
            )

            response = client.post(
                quotation_url,
                headers=supplier,
                json={
                    "tender_id": str(uuid4()),
                },
            )

            verify(
                "Unknown tender quotation rejected",
                response.status_code == 404,
            )

            # ==========================================
            # PART 5: SERVER-CONTROLLED FIELDS
            # ==========================================

            response = client.post(
                quotation_url,
                headers=supplier,
                json={
                    **draft_payload,
                    "status": "accepted",
                },
            )

            verify(
                "Quotation status injection rejected",
                response.status_code == 422,
            )

            # ==========================================
            # PART 6: SUPPLIER QUOTATION VISIBILITY
            # ==========================================

            response = client.get(
                quotation_url,
                headers=supplier,
            )

            verify(
                "Supplier quotation listing successful",
                response.status_code == 200,
            )

            quotations = response.json()

            verify(
                "Quotation list restricted to supplier organization",
                (
                    isinstance(quotations, list)
                    and all(
                        item["supplier_organization_id"]
                        == str(organizations["supplier"])
                        for item in quotations
                    )
                ),
            )

            verify(
                "Private quotation response caching disabled",
                response.headers.get("Cache-Control")
                == "no-store",
            )

            print(
                "Visible supplier quotations:",
                len(quotations),
            )

            # ==========================================
            # PART 7: PAGINATION VALIDATION
            # ==========================================

            response = client.get(
                quotation_url,
                headers=supplier,
                params={"limit": 0},
            )

            verify(
                "Invalid pagination limit rejected",
                response.status_code == 422,
            )

            response = client.get(
                quotation_url,
                headers=supplier,
                params={"offset": -1},
            )

            verify(
                "Invalid pagination offset rejected",
                response.status_code == 422,
            )

            # ==========================================
            # PART 8: QUOTATION RETRIEVAL VALIDATION
            # ==========================================

            response = client.get(
                unknown_quotation_url,
                headers=supplier,
            )

            verify(
                "Unknown quotation rejected",
                response.status_code == 404,
            )

            response = client.get(
                f"{quotation_url}/invalid-uuid",
                headers=supplier,
            )

            verify(
                "Invalid quotation UUID rejected",
                response.status_code == 422,
            )

            assert passed == 21

            print()
            print("=" * 60)
            print("FINAL QUOTATION MANAGEMENT SUMMARY")
            print("=" * 60)

            print("Tests passed:", passed)
            print("Tests failed: 0")
            print("Authentication restrictions: Verified")
            print("Buyer and auditor restrictions: Verified")
            print("Organization spoofing protection: Verified")
            print("Unpublished tender protection: Verified")
            print("Cancelled tender protection: Verified")
            print("Status injection protection: Verified")
            print("Supplier list access: Verified")
            print("Pagination validation: Verified")

            print()
            print(
                "Successful quotation creation and "
                "populated ownership testing: Pending"
            )

            print(
                "All current quotation access tests passed."
            )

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
