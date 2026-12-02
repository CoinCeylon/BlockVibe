
from getpass import getpass
from uuid import uuid4

import httpx

from app.core.config import settings


BASE_URL = "http://127.0.0.1:8000/api/v1/auth"

EMAIL = "fairtender.buyer@example.com"


def run_tests():

    password = getpass(
        f"Password for {EMAIL}: "
    )

    passed = 0
    headers = None
    original_profile = None
    profile_changed = False

    with httpx.Client(timeout=30.0) as client:

        try:

            print("=" * 60)
            print("FAIRTENDER PROFILE AND CORS TESTS")
            print("=" * 60)

            def verify(label, condition):

                nonlocal passed

                assert condition, label

                passed += 1

                print(f"[PASS {passed:02d}] {label}")

            # TEST 1: Login

            response = client.post(
                f"{BASE_URL}/login",
                json={
                    "email": EMAIL,
                    "password": password,
                },
            )

            verify(
                "Buyer login",
                response.status_code == 200,
            )

            headers = {
                "Authorization": (
                    f"Bearer "
                    f"{response.json()['access_token']}"
                )
            }

            # Read original profile.

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            assert response.status_code == 200

            original_user = response.json()

            original_profile = original_user["profile"]

            assert original_profile is not None

            original_memberships = (
                original_user["memberships"]
            )

            # TEST 2: Reject unauthenticated update.

            response = client.patch(
                f"{BASE_URL}/profile",
                json={
                    "full_name": "Unauthorized User"
                },
            )

            verify(
                "Unauthenticated update rejected",
                response.status_code == 401,
            )

            # TEST 3: Update own profile.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "full_name": "Demo Buyer Updated",
                    "phone": "0770000000",
                },
            )

            profile_changed = (
                response.status_code == 200
            )

            verify(
                "Profile update successful",
                response.status_code == 200,
            )

            result = response.json()

            assert (
                result["user_id"]
                == original_user["user_id"]
            )

            assert (
                result["full_name"]
                == "Demo Buyer Updated"
            )

            assert result["phone"] == "0770000000"

            # TEST 4: Verify persisted values.

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            assert response.status_code == 200

            updated_user = response.json()

            verify(
                "Updated profile persisted",
                (
                    updated_user["profile"]["full_name"]
                    == "Demo Buyer Updated"
                    and
                    updated_user["profile"]["phone"]
                    == "0770000000"
                ),
            )

            # TEST 5: Reject role injection.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "role": "auditor",
                },
            )

            verify(
                "Role injection rejected",
                response.status_code == 422,
            )

            # TEST 6: Reject user ID injection.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "user_id": str(uuid4()),
                    "full_name": "Another User",
                },
            )

            verify(
                "User ID injection rejected",
                response.status_code == 422,
            )

            # TEST 7: Reject organisation injection.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "organization_id": str(uuid4()),
                },
            )

            verify(
                "Organization injection rejected",
                response.status_code == 422,
            )

            # TEST 8: Reject account status changes.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "is_active": False,
                },
            )

            verify(
                "Account status injection rejected",
                response.status_code == 422,
            )

            # TEST 9: Reject invalid full name.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "full_name": None,
                },
            )

            verify(
                "Null full name rejected",
                response.status_code == 422,
            )

            # TEST 10: Reject empty update.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={},
            )

            verify(
                "Empty profile update rejected",
                response.status_code == 422,
            )

            # TEST 11: Verify roles remain unchanged.

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            assert response.status_code == 200

            verify(
                "Original memberships preserved",
                response.json()["memberships"]
                == original_memberships,
            )

            # TEST 12: Allowed CORS origin.

            frontend_origin = (
                settings.FRONTEND_URL.rstrip("/")
            )

            preflight_headers = {
                "Origin": frontend_origin,
                "Access-Control-Request-Method": "PATCH",
                "Access-Control-Request-Headers": (
                    "authorization,content-type,"
                    "x-organization-id"
                ),
            }

            response = client.options(
                f"{BASE_URL}/profile",
                headers=preflight_headers,
            )

            verify(
                "Configured frontend origin allowed",
                (
                    response.status_code == 200
                    and
                    response.headers.get(
                        "access-control-allow-origin"
                    ) == frontend_origin
                ),
            )

            # TEST 13: Unauthorized CORS origin.

            response = client.options(
                f"{BASE_URL}/profile",
                headers={
                    **preflight_headers,
                    "Origin": (
                        "https://untrusted.example.com"
                    ),
                },
            )

            verify(
                "Untrusted browser origin rejected",
                (
                    response.status_code == 400
                    and
                    "access-control-allow-origin"
                    not in response.headers
                ),
            )

            # TEST 14: Actual authenticated browser request.

            response = client.get(
                f"{BASE_URL}/me",
                headers={
                    **headers,
                    "Origin": frontend_origin,
                },
            )

            verify(
                "Authenticated frontend request allowed",
                (
                    response.status_code == 200
                    and
                    response.headers.get(
                        "access-control-allow-origin"
                    ) == frontend_origin
                ),
            )

            # TEST 15: Restore original profile.

            response = client.patch(
                f"{BASE_URL}/profile",
                headers=headers,
                json={
                    "full_name": (
                        original_profile["full_name"]
                    ),
                    "phone": original_profile["phone"],
                },
            )

            assert response.status_code == 200

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            verify(
                "Original profile restored",
                (
                    response.status_code == 200
                    and
                    response.json()["profile"]
                    == original_profile
                ),
            )

            profile_changed = False

            assert passed == 15

            print()
            print("=" * 60)
            print("FINAL PROFILE AND CORS SUMMARY")
            print("=" * 60)

            print("Tests passed:", passed)
            print("Tests failed: 0")
            print("Profile management: Verified")
            print("Privilege escalation: Rejected")
            print("Frontend CORS: Verified")
            print("Original profile: Restored")
            print("All profile and CORS tests passed.")

        finally:

            if headers:

                try:

                    if (
                        profile_changed
                        and original_profile is not None
                    ):

                        response = client.patch(
                            f"{BASE_URL}/profile",
                            headers=headers,
                            json={
                                "full_name": (
                                    original_profile["full_name"]
                                ),
                                "phone": original_profile["phone"],
                            },
                        )

                        print(
                            "Cleanup restore status:",
                            response.status_code,
                        )

                finally:

                    response = client.post(
                        f"{BASE_URL}/logout",
                        headers=headers,
                    )

                    print(
                        "Test session logout:",
                        response.status_code,
                    )


if __name__ == "__main__":

    run_tests()
