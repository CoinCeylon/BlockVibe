
from getpass import getpass

import httpx

from app.core.config import settings


def run_tests():

    print("=" * 60)
    print("FAIRTENDER REAL AUTHENTICATION TEST")
    print("=" * 60)

    email = input(
        "Test user email: "
    ).strip().lower()

    password = getpass(
        "Test user password: "
    )

    url = settings.SUPABASE_URL.rstrip("/")

    headers = {
        "apikey": (
            settings.SUPABASE_PUBLISHABLE_KEY
            .get_secret_value()
        )
    }

    try:

        # TEST 1: Supabase password authentication

        response = httpx.post(
            f"{url}/auth/v1/token",
            params={
                "grant_type": "password"
            },
            headers=headers,
            json={
                "email": email,
                "password": password,
            },
            timeout=15.0,
            follow_redirects=False,
        )

        print()
        print(
            "Supabase login status:",
            response.status_code,
        )

        if response.status_code != 200:

            print(
                "Login failed. Check credentials "
                "and email confirmation."
            )

            raise SystemExit(1)

        session = response.json()

        access_token = session["access_token"]

        assert access_token
        assert session.get("refresh_token")

        print("[PASS] Supabase authentication")
        print("[PASS] Access token received")
        print("[PASS] Refresh token received")

        # TEST 2: Protected FastAPI endpoint

        result = httpx.get(
            "http://127.0.0.1:8000/api/v1/auth/me",
            headers={
                "Authorization": f"Bearer {access_token}"
            },
            timeout=20.0,
            follow_redirects=False,
        )

        print()
        print(
            "Protected endpoint status:",
            result.status_code,
        )

        if result.status_code != 200:

            print("Protected endpoint test failed.")

            raise SystemExit(1)

        data = result.json()

        print("[PASS] Genuine access token accepted")

        # TEST 3: Verify authenticated identity

        assert data["user_id"] == session["user"]["id"]

        assert data["email"].lower() == email

        print("[PASS] User identity matches")

        # TEST 4: Verify onboarded buyer

        assert email == "fairtender.buyer@example.com"
        assert data["profile"] is not None
        assert len(data["memberships"]) == 1
        assert data["memberships"][0]["role"] == "buyer"
        assert data["onboarding_required"] is False

        print("[PASS] Onboarded buyer profile and membership")

        print()
        print("=" * 60)
        print("FINAL AUTHENTICATION SUMMARY")
        print("=" * 60)

        print("Supabase authentication: Successful")
        print("Access-token verification: Successful")
        print("Protected API access: Successful")
        print("User identity verified: True")

        print(
            "Application profile exists:",
            data["profile"] is not None,
        )

        print(
            "Organization memberships:",
            len(data["memberships"]),
        )

        print(
            "Onboarding required:",
            data["onboarding_required"],
        )

        print()
        print("All real authentication tests passed.")

    except httpx.RequestError:

        print(
            "Network or authentication service "
            "connection failed."
        )

        raise SystemExit(1) from None


if __name__ == "__main__":

    run_tests()
