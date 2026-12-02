
from getpass import getpass

import httpx


BASE_URL = "http://127.0.0.1:8000/api/v1/auth"


def run_tests():

    email = input("Test user email: ").strip().lower()

    password = getpass("Test user password: ")

    with httpx.Client(timeout=25.0) as client:

        print()
        print("=" * 60)
        print("FAIRTENDER AUTH SESSION TESTS")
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

        session = response.json()

        access_token = session["access_token"]
        refresh_token = session["refresh_token"]

        assert access_token
        assert refresh_token

        print("[PASS 01] Login API")

        # TEST 2: Current user

        response = client.get(
            f"{BASE_URL}/me",
            headers={
                "Authorization": f"Bearer {access_token}"
            },
        )

        assert response.status_code == 200

        assert response.json()["email"].lower() == email

        print("[PASS 02] Authenticated user identity")

        # TEST 3: Refresh session

        response = client.post(
            f"{BASE_URL}/refresh",
            json={
                "refresh_token": refresh_token
            },
        )

        assert response.status_code == 200, (
            f"Refresh failed: {response.status_code}"
        )

        session = response.json()

        access_token = session["access_token"]
        refresh_token = session["refresh_token"]

        assert access_token
        assert refresh_token

        print("[PASS 03] Session refresh")

        # TEST 4: Refreshed access token

        response = client.get(
            f"{BASE_URL}/me",
            headers={
                "Authorization": f"Bearer {access_token}"
            },
        )

        assert response.status_code == 200

        assert response.json()["email"].lower() == email

        print("[PASS 04] Refreshed access token")

        # TEST 5: Logout

        response = client.post(
            f"{BASE_URL}/logout",
            headers={
                "Authorization": f"Bearer {access_token}"
            },
        )

        assert response.status_code == 204

        print("[PASS 05] Logout API")

        # TEST 6: Revoked refresh token

        response = client.post(
            f"{BASE_URL}/refresh",
            json={
                "refresh_token": refresh_token
            },
        )

        assert response.status_code == 401, (
            "Revoked refresh token was not rejected "
            f"as expected: {response.status_code}"
        )

        print("[PASS 06] Revoked refresh token rejected")

        # TEST 7: Logout without authentication

        response = client.post(
            f"{BASE_URL}/logout"
        )

        assert response.status_code == 401

        print("[PASS 07] Unauthorized logout rejected")

        # TEST 8: Invalid registration request

        invalid_password = "weak"

        response = client.post(
            f"{BASE_URL}/register",
            json={
                "email": email,
                "password": invalid_password,
            },
        )

        assert response.status_code == 422

        assert invalid_password not in response.text

        print("[PASS 08] Weak password rejected safely")

        print()
        print("=" * 60)
        print("FINAL SESSION TEST SUMMARY")
        print("=" * 60)

        print("Tests passed: 8")
        print("Tests failed: 0")
        print("All authentication session tests passed.")


if __name__ == "__main__":

    run_tests()
