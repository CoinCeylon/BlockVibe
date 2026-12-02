
from getpass import getpass

import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1/auth"

BUYER_EMAIL = "fairtender.buyer@example.com"

SUPPLIER_EMAIL = "fairtender.supplier@example.com"


def login(client, email):

    password = getpass(f"Password for {email}: ")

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

    return {
        "Authorization": (
            f"Bearer {response.json()['access_token']}"
        )
    }


def current_user(client, headers):

    response = client.get(
        f"{BASE_URL}/me",
        headers=headers,
    )

    assert response.status_code == 200

    return response.json()


def organization_context(
    client,
    headers,
    organization_id,
):

    return client.get(
        f"{BASE_URL}/context",
        headers={
            **headers,
            "X-Organization-ID": organization_id,
        },
    )


def run_tests():

    sessions = []

    with httpx.Client(timeout=30.0) as client:

        try:

            print("=" * 60)
            print("FAIRTENDER MULTI-USER RBAC TESTS")
            print("=" * 60)

            # TEST 1: Buyer authentication

            buyer_headers = login(
                client,
                BUYER_EMAIL,
            )

            sessions.append(buyer_headers)

            buyer = current_user(
                client,
                buyer_headers,
            )

            assert not buyer["onboarding_required"]
            assert len(buyer["memberships"]) == 1

            buyer_membership = buyer["memberships"][0]

            assert buyer_membership["role"] == "buyer"

            buyer_org_id = (
                buyer_membership["organization_id"]
            )

            print("[PASS 01] Buyer account verified")

            # TEST 2: Supplier authentication

            supplier_headers = login(
                client,
                SUPPLIER_EMAIL,
            )

            sessions.append(supplier_headers)

            supplier = current_user(
                client,
                supplier_headers,
            )

            assert buyer["user_id"] != supplier["user_id"]

            print("[PASS 02] Separate supplier identity")

            # TEST 3: Supplier onboarding

            if supplier["onboarding_required"]:

                response = client.post(
                    f"{BASE_URL}/onboarding",
                    headers=supplier_headers,
                    json={
                        "full_name": "Demo Supplier",
                        "organization_name": (
                            "FairTender Demo Suppliers"
                        ),
                        "organization_type": "supplier",
                    },
                )

                assert response.status_code == 201, (
                    f"Onboarding failed: "
                    f"{response.status_code}"
                )

                assert response.json()["role"] == "supplier"

            supplier = current_user(
                client,
                supplier_headers,
            )

            assert not supplier["onboarding_required"]
            assert len(supplier["memberships"]) == 1

            supplier_membership = (
                supplier["memberships"][0]
            )

            assert (
                supplier_membership["role"]
                == "supplier"
            )

            assert (
                supplier_membership["organization_name"]
                == "FairTender Demo Suppliers"
            )

            supplier_org_id = (
                supplier_membership["organization_id"]
            )

            assert buyer_org_id != supplier_org_id

            print("[PASS 03] Supplier onboarding verified")

            # TEST 4: Buyer accesses own organization

            response = organization_context(
                client,
                buyer_headers,
                buyer_org_id,
            )

            assert response.status_code == 200
            assert response.json()["role"] == "buyer"

            print("[PASS 04] Buyer own organization access")

            # TEST 5: Supplier accesses own organization

            response = organization_context(
                client,
                supplier_headers,
                supplier_org_id,
            )

            assert response.status_code == 200
            assert response.json()["role"] == "supplier"

            print("[PASS 05] Supplier own organization access")

            # TEST 6: Buyer attempts supplier organization access

            response = organization_context(
                client,
                buyer_headers,
                supplier_org_id,
            )

            assert response.status_code == 403

            print("[PASS 06] Buyer cross-organization access denied")

            # TEST 7: Supplier attempts buyer organization access

            response = organization_context(
                client,
                supplier_headers,
                buyer_org_id,
            )

            assert response.status_code == 403

            print("[PASS 07] Supplier cross-organization access denied")

            # TEST 8: Supplier attempts duplicate onboarding

            response = client.post(
                f"{BASE_URL}/onboarding",
                headers=supplier_headers,
                json={
                    "full_name": "Demo Supplier",
                    "organization_name": "Unauthorized Buyer",
                    "organization_type": "buyer",
                },
            )

            assert response.status_code == 409

            print("[PASS 08] Duplicate onboarding and role change denied")

            # TEST 9: Supplier attempts to inject auditor role

            response = client.post(
                f"{BASE_URL}/onboarding",
                headers=supplier_headers,
                json={
                    "full_name": "Demo Supplier",
                    "organization_name": "Unauthorized Auditor",
                    "organization_type": "supplier",
                    "role": "auditor",
                },
            )

            assert response.status_code == 422

            print("[PASS 09] Auditor role injection denied")

            # TEST 10: Verify memberships remain unchanged

            buyer = current_user(
                client,
                buyer_headers,
            )

            supplier = current_user(
                client,
                supplier_headers,
            )

            assert len(buyer["memberships"]) == 1
            assert len(supplier["memberships"]) == 1

            assert (
                buyer["memberships"][0]["role"]
                == "buyer"
            )

            assert (
                supplier["memberships"][0]["role"]
                == "supplier"
            )

            assert (
                buyer["memberships"][0]["organization_id"]
                == buyer_org_id
            )

            assert (
                supplier["memberships"][0]["organization_id"]
                == supplier_org_id
            )

            print("[PASS 10] Original roles and memberships preserved")

            print()
            print("=" * 60)
            print("FINAL MULTI-USER RBAC SUMMARY")
            print("=" * 60)

            print("Tests passed: 10")
            print("Tests failed: 0")

            print("Buyer: FairTender Demo University")
            print("Supplier: FairTender Demo Suppliers")

            print("Separate identities: Verified")
            print("Organization isolation: Verified")
            print("Role injection: Rejected")

            print()
            print("All buyer and supplier access tests passed.")

        finally:

            for headers in sessions:

                try:

                    response = client.post(
                        f"{BASE_URL}/logout",
                        headers=headers,
                    )

                    print(
                        "Test session logout:",
                        response.status_code,
                    )

                except httpx.RequestError:

                    print(
                        "Test session logout "
                        "could not be verified."
                    )


if __name__ == "__main__":

    run_tests()
