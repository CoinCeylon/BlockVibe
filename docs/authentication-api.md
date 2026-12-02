
# FairTender AI — Authentication API

## Backend Connection

Local API base URL:
http://127.0.0.1:8000/api/v1

Swagger:
http://127.0.0.1:8000/docs

OpenAPI:
http://127.0.0.1:8000/openapi.json

Allowed development frontend origin:
http://localhost:5173

## Authentication

Protected endpoints require:

    Authorization: Bearer ACCESS_TOKEN

Organization-specific endpoints also require:

    X-Organization-ID: ORGANIZATION_UUID

Organization membership and role permissions are
verified by the backend.

## Available Endpoints

| Method | Path | Success Status |
|--------|------|----------------|
| POST | /auth/register | 202 |
| POST | /auth/login | 200 |
| POST | /auth/refresh | 200 |
| POST | /auth/logout | 204 |
| GET | /auth/me | 200 |
| POST | /auth/onboarding | 201 |
| GET | /auth/context | 200 |
| PATCH | /auth/profile | 200 |

## 1. Register

POST /auth/register

Request:

    {
      "email": "user@example.com",
      "password": "USER_PASSWORD"
    }

Minimum registration password length: 12 characters.

Response:

    {
      "message": "If registration is available for this email, check your inbox for confirmation instructions."
    }

Email confirmation is required.

The registration endpoint has been implemented, but
successful email delivery and confirmation are still
pending end-to-end verification.

## 2. Login

POST /auth/login

Request:

    {
      "email": "user@example.com",
      "password": "USER_PASSWORD"
    }

Response:

    {
      "access_token": "ACCESS_TOKEN",
      "refresh_token": "REFRESH_TOKEN",
      "token_type": "bearer",
      "expires_in": 3600
    }

The expires_in value is illustrative. Use the actual
value returned by the server.

## 3. Get Current User

GET /auth/me

Requires Bearer access token.

Response structure:

    {
      "user_id": "USER_UUID",
      "email": "user@example.com",
      "profile": {
        "full_name": "Demo Buyer",
        "phone": null,
        "avatar_url": null
      },
      "memberships": [
        {
          "organization_id": "ORGANIZATION_UUID",
          "organization_name": "Demo University",
          "organization_type": "buyer",
          "role": "buyer"
        }
      ],
      "onboarding_required": false
    }

A newly authenticated user may have a null profile,
empty memberships and onboarding_required set to true.

Use verified membership roles for portal navigation.

## 4. Onboarding

POST /auth/onboarding

Requires Bearer access token.

Request:

    {
      "full_name": "Demo Buyer",
      "organization_name": "Demo University",
      "organization_type": "buyer",
      "phone": null,
      "registration_number": null
    }

Allowed organization types:

- buyer
- supplier

Response:

    {
      "user_id": "USER_UUID",
      "organization_id": "ORGANIZATION_UUID",
      "organization_name": "Demo University",
      "role": "buyer",
      "onboarding_required": false
    }

Auditors are provisioned by an administrator.

Clients cannot supply a user ID, organization ID
or application role during onboarding.

Repeated onboarding returns 409 Conflict.

## 5. Organization Context

GET /auth/context

Required headers:

    Authorization: Bearer ACCESS_TOKEN
    X-Organization-ID: ORGANIZATION_UUID

Response:

    {
      "user_id": "USER_UUID",
      "organization_id": "ORGANIZATION_UUID",
      "organization_name": "Demo University",
      "organization_type": "buyer",
      "role": "buyer"
    }

Unauthorized organization access returns 403.

## 6. Refresh Session

POST /auth/refresh

Request:

    {
      "refresh_token": "REFRESH_TOKEN"
    }

Returns the same response structure as login.

Replace both tokens using the latest response.
Avoid concurrent refresh requests.

## 7. Logout

POST /auth/logout

Requires Bearer access token.

Response: 204 No Content.

The current session's refresh credentials are revoked.

Previously issued access tokens may remain valid
until expiration. Clear client-side session data.

## 8. Update Profile

PATCH /auth/profile

Requires Bearer access token.

Request:

    {
      "full_name": "Updated Name",
      "phone": null
    }

Both fields are optional, but at least one must
be supplied.

Phone can be cleared using null.
Full name cannot be null.

Response:

    {
      "user_id": "USER_UUID",
      "full_name": "Updated Name",
      "phone": null,
      "avatar_url": null
    }

Roles, memberships, user IDs and account status
cannot be changed through this endpoint.

## HTTP Error Handling

| Status | Meaning |
|--------|---------|
| 400 | Invalid registration or request |
| 401 | Invalid credentials or authentication |
| 403 | Insufficient permissions |
| 409 | Onboarding already completed |
| 422 | Invalid request data |
| 429 | Authentication rate limit |
| 503 | Service unavailable |

Errors use a JSON detail field.

## Frontend Integration Flow

1. Call login.
2. Manage the returned session securely.
3. Call GET /auth/me.
4. Redirect new users to onboarding when required.
5. Retrieve verified organization membership.
6. Open the relevant role-based portal.
7. Include the Bearer token in protected requests.
8. Include the organization ID for scoped requests.
9. Refresh the session when necessary.
10. Clear session data on logout.

Do not store passwords or expose database credentials.

Avoid storing tokens in persistent browser storage
without an agreed security design.

Do not trust frontend role selection as authorization.

Do not use credentialed cross-origin cookie requests
with the current CORS configuration.

## Verified Development Accounts

- fairtender.buyer@example.com
- fairtender.supplier@example.com
- fairtender.auditor@example.com

These are synthetic demonstration accounts.
Passwords must never be committed or documented.

## Current Limitations

- Public registration email confirmation is untested.
- Password reset and email change APIs are pending.
- Browser session persistence requires agreement.
- Procurement resource authorization will be
  implemented in the corresponding API modules.

Authentication and role dependencies have passed
initial backend integration testing.
