
from getpass import getpass

import httpx

from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient

from app.core.authorization import (
    OrganizationContext,
    require_buyer,
    require_supplier,
    require_auditor,
    require_buyer_or_auditor,
)


BASE_URL = "http://127.0.0.1:8000/api/v1/auth"


ACCOUNTS = {
    "buyer": "fairtender.buyer@example.com",
    "supplier": "fairtender.supplier@example.com",
    "auditor": "fairtender.auditor@example.com",
}


# Temporary test application.
# These routes are not registered in app/main.py.

test_app = FastAPI()


def create_test_endpoint(dependency):

    def endpoint(
        context: OrganizationContext = Depends(
            dependency
        ),
    ):

        return {
            "role": context.role,
            "organization_id": str(
                context.organization_id
            ),
        }

    return endpoint


DEPENDENCIES = {
    "buyer": require_buyer,
    "supplier": require_supplier,
    "auditor": require_auditor,
    "buyer-or-auditor": require_buyer_or_auditor,
}


for name, dependency in DEPENDENCIES.items():

    test_app.add_api_route(
        f"/test/{name}",
        create_test_endpoint(dependency),
        methods=["GET"],
    )


EXPECTED = {
    "buyer": {
        "buyer": 200,
        "supplier": 403,
        "auditor": 403,
        "buyer-or-auditor": 200,
    },
    "supplier": {
        "buyer": 403,
        "supplier": 200,
        "auditor": 403,
        "buyer-or-auditor": 403,
    },
    "auditor": {
        "buyer": 403,
        "supplier": 403,
        "auditor": 200,
        "buyer-or-auditor": 200,
    },
}


def run_tests():

    sessions = {}
    organizations = {}
    identities = {}

    passed = 0

    with httpx.Client(timeout=30.0) as client:

        try:

            print("=" * 60)
            print("FAIRTENDER ROLE PERMISSION TESTS")
            print("=" * 60)

            # Authenticate all three real Supabase users.

            for role, email in ACCOUNTS.items():

                password = getpass(
                    f"Password for {email}: "
                )

                response = client.post(
                    f"{BASE_URL}/login",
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

                sessions[role] = headers

                response = client.get(
                    f"{BASE_URL}/me",
                    headers=headers,
                )

                assert response.status_code == 200

                user = response.json()

                assert not user["onboarding_required"]

                assert len(user["memberships"]) == 1

                membership = user["memberships"][0]

                assert membership["role"] == role

                organizations[role] = (
                    membership["organization_id"]
                )

                identities[role] = user["user_id"]

                print(
                    f"[VERIFIED] {role} identity and membership"
                )

            # Verify three separate users.

            assert len(set(identities.values())) == 3

            # Buyer and auditor share an organization.

            assert (
                organizations["buyer"]
                == organizations["auditor"]
            )

            # Supplier belongs to a separate organization.

            assert (
                organizations["supplier"]
                != organizations["buyer"]
            )

            print()
            print("All three account contexts verified.")
            print()

            # Test actual role dependencies.

            with TestClient(test_app) as test_client:

                for role in ACCOUNTS:

                    headers = {
                        **sessions[role],
                        "X-Organization-ID": (
                            organizations[role]
                        ),
                    }

                    for endpoint, expected_status in (
                        EXPECTED[role].items()
                    ):

                        response = test_client.get(
                            f"/test/{endpoint}",
                            headers=headers,
                        )

                        assert (
                            response.status_code
                            == expected_status
                        ), (
                            f"{role} -> {endpoint}: "
                            f"Expected {expected_status}, "
                            f"received {response.status_code}"
                        )

                        if expected_status == 200:

                            result = response.json()

                            assert result["role"] == role

                            assert (
                                result["organization_id"]
                                == organizations[role]
                            )

                        passed += 1

                        print(
                            f"[PASS {passed:02d}] "
                            f"{role} -> {endpoint}: "
                            f"{expected_status}"
                        )

                # Auditor attempts supplier organization access.

                response = test_client.get(
                    "/test/auditor",
                    headers={
                        **sessions["auditor"],
                        "X-Organization-ID": (
                            organizations["supplier"]
                        ),
                    },
                )

                assert response.status_code == 403

                passed += 1

                print(
                    f"[PASS {passed:02d}] "
                    "Auditor cross-organization access denied"
                )

                # Supplier attempts access to buyer organization.

                response = test_client.get(
                    "/test/supplier",
                    headers={
                        **sessions["supplier"],
                        "X-Organization-ID": (
                            organizations["buyer"]
                        ),
                    },
                )

                assert response.status_code == 403

                passed += 1

                print(
                    f"[PASS {passed:02d}] "
                    "Supplier cross-organization access denied"
                )

            assert passed == 14

            print()
            print("=" * 60)
            print("FINAL ROLE PERMISSION SUMMARY")
            print("=" * 60)
            print("Authenticated users: 3")
            print("Roles verified: 3")
            print("Tests passed:", passed)
            print("Tests failed: 0")
            print("Role separation: Verified")
            print("Organization isolation: Verified")
            print("All role permission tests passed.")

        finally:

            for role, headers in sessions.items():

                try:

                    response = client.post(
                        f"{BASE_URL}/logout",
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
