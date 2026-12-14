
from getpass import getpass
from uuid import uuid4

import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1/auth"


def run_tests():

    email = input(
        "Test user email: "
    ).strip().lower()

    password = getpass(
        "Test user password: "
    )

    assert email == "fairtender.buyer@example.com", (
        "Use the dedicated buyer test account."
    )

    payload = {
        "full_name": "Demo Buyer",
        "organization_name": "FairTender Demo University",
        "organization_type": "buyer",
    }

    with httpx.Client(timeout=30.0) as client:

        print("=" * 60)
        print("FAIRTENDER ONBOARDING AND ACCESS TESTS")
        print("=" * 60)

        # TEST 1: Login

        response = client.post(
            f"{BASE_URL}/login",
            json={
                "email": email,
                "password": password,
            },
        )

        assert response.status_code == 200, (
            f"Login failed: {response.status_code}"
        )

        access_token = response.json()["access_token"]

        headers = {
            "Authorization": f"Bearer {access_token}"
        }

        print("[PASS 01] Login successful")

        try:

            # TEST 2: Reject unauthenticated onboarding

            response = client.post(
                f"{BASE_URL}/onboarding",
                json=payload,
            )

            assert response.status_code == 401

            print("[PASS 02] Unauthorized onboarding rejected")

            # TEST 3: Reject self-assigned auditor role

            response = client.post(
                f"{BASE_URL}/onboarding",
                headers=headers,
                json={
                    **payload,
                    "organization_type": "auditor",
                },
            )

            assert response.status_code == 422

            print("[PASS 03] Auditor self-registration rejected")

            # TEST 4: Reject injected organization ID

            response = client.post(
                f"{BASE_URL}/onboarding",
                headers=headers,
                json={
                    **payload,
                    "organization_id": str(uuid4()),
                },
            )

            assert response.status_code == 422

            print("[PASS 04] Organization ID injection rejected")

            # TEST 5: Complete onboarding if needed

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            assert response.status_code == 200

            current_user = response.json()

            if current_user["onboarding_required"]:

                response = client.post(
                    f"{BASE_URL}/onboarding",
                    headers=headers,
                    json=payload,
                )

                assert response.status_code == 201, (
                    f"Onboarding failed: {response.status_code}"
                )

                result = response.json()

                assert result["role"] == "buyer"

                organization_id = result["organization_id"]

                print("[PASS 05] Buyer onboarding successful")

            else:

                memberships = current_user["memberships"]

                assert len(memberships) == 1

                membership = memberships[0]

                assert membership["role"] == "buyer"

                assert (
                    membership["organization_name"]
                    == payload["organization_name"]
                )

                organization_id = membership["organization_id"]

                print("[PASS 05] Existing demo onboarding verified")

            # TEST 6: Retrieve updated user profile

            response = client.get(
                f"{BASE_URL}/me",
                headers=headers,
            )

            assert response.status_code == 200

            data = response.json()

            assert data["profile"] is not None

            assert data["onboarding_required"] is False

            assert data["profile"]["full_name"] == "Demo Buyer"

            assert len(data["memberships"]) == 1

            assert data["memberships"][0]["role"] == "buyer"

            assert (
                data["memberships"][0]["organization_id"]
                == organization_id
            )

            print("[PASS 06] Profile and membership verified")

            # TEST 7: Reject duplicate onboarding

            response = client.post(
                f"{BASE_URL}/onboarding",
                headers=headers,
                json=payload,
            )

            assert response.status_code == 409

            print("[PASS 07] Duplicate onboarding rejected")

            # TEST 8: Access own organization

            organization_headers = {
                **headers,
                "X-Organization-ID": organization_id,
            }

            response = client.get(
                f"{BASE_URL}/context",
                headers=organization_headers,
            )

            assert response.status_code == 200

            context = response.json()

            assert context["role"] == "buyer"

            assert context["organization_id"] == organization_id

            print("[PASS 08] Own organization access")

            # TEST 9: Reject access to an unknown organization

            response = client.get(
                f"{BASE_URL}/context",
                headers={
                    **headers,
                    "X-Organization-ID": str(uuid4()),
                },
            )

            assert response.status_code == 403

            print("[PASS 09] Unauthorized organization access denied")

            # TEST 10: Reject missing organization context

            response = client.get(
                f"{BASE_URL}/context",
                headers=headers,
            )

            assert response.status_code == 422

            print("[PASS 10] Missing organization context rejected")

            print()
            print("=" * 60)
            print("FINAL ONBOARDING TEST SUMMARY")
            print("=" * 60)

            print("Tests passed: 10")
            print("Tests failed: 0")
            print("Role: buyer")
            print("Organization:", context["organization_name"])
            print("Onboarding required: False")
            print("All onboarding and access tests passed.")

        finally:

            try:

                logout_response = client.post(
                    f"{BASE_URL}/logout",
                    headers=headers,
                )

                print(
                    "Test session logout status:",
                    logout_response.status_code,
                )

            except httpx.RequestError:

                print("Test session logout could not be verified.")


if __name__ == "__main__":

    run_tests()
