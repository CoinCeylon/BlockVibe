
from pathlib import Path

from dotenv import dotenv_values

from sqlalchemy import create_engine, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.models import (
    Profile,
    Organization,
    OrganizationMember,
    AuditLog,
)


BUYER_EMAIL = "fairtender.buyer@example.com"
AUDITOR_EMAIL = "fairtender.auditor@example.com"

ORGANIZATION_NAME = "FairTender Demo University"

BASE_DIR = Path(__file__).resolve().parents[1]


def provision_auditor():

    config = dotenv_values(
        BASE_DIR / ".env.migrations"
    )

    database_url = config.get(
        "MIGRATION_DATABASE_URL"
    )

    assert database_url, (
        "Administrator database configuration missing."
    )

    engine = create_engine(
        database_url,
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    try:

        with Session(engine) as db:

            with db.begin():

                administrator = db.execute(
                    text("SELECT current_user")
                ).scalar_one()

                assert administrator == "postgres"

                print("Administrator connection verified.")

                # Identify confirmed Supabase Auth users.

                def find_user(email):

                    return db.execute(
                        text("""
                            SELECT id
                            FROM auth.users
                            WHERE lower(email) = :email
                            AND email_confirmed_at IS NOT NULL
                        """),
                        {"email": email},
                    ).scalar_one()

                buyer_id = find_user(BUYER_EMAIL)

                auditor_id = find_user(AUDITOR_EMAIL)

                assert buyer_id != auditor_id

                print("Buyer identity verified.")
                print("Auditor identity verified.")

                # Locate the existing buyer organization.

                organization = db.execute(
                    select(Organization)
                    .join(
                        OrganizationMember,
                        OrganizationMember.organization_id
                        == Organization.id,
                    )
                    .where(
                        OrganizationMember.profile_id
                        == buyer_id,
                        OrganizationMember.role == "buyer",
                        OrganizationMember.is_active.is_(True),
                        Organization.name == ORGANIZATION_NAME,
                        Organization.organization_type == "buyer",
                        Organization.is_active.is_(True),
                    )
                ).scalar_one()

                print("Target organization verified.")

                # Create the auditor profile if necessary.

                db.execute(
                    insert(Profile)
                    .values(
                        id=auditor_id,
                        full_name="Demo Auditor",
                    )
                    .on_conflict_do_nothing(
                        index_elements=["id"]
                    )
                )

                profile = db.execute(
                    select(Profile)
                    .where(Profile.id == auditor_id)
                    .with_for_update()
                ).scalar_one()

                assert profile.is_active

                # Check existing memberships.

                memberships = db.execute(
                    select(OrganizationMember)
                    .where(
                        OrganizationMember.profile_id
                        == auditor_id
                    )
                ).scalars().all()

                if memberships:

                    assert len(memberships) == 1

                    membership = memberships[0]

                    assert membership.role == "auditor"
                    assert membership.is_active

                    assert (
                        membership.organization_id
                        == organization.id
                    )

                    print(
                        "Existing auditor membership verified."
                    )

                else:

                    membership = OrganizationMember(
                        profile_id=auditor_id,
                        organization_id=organization.id,
                        role="auditor",
                    )

                    db.add(membership)

                    db.flush()

                    audit = AuditLog(
                        event_type="AUDITOR_MEMBERSHIP_ASSIGNED",
                        resource_type="organization",
                        resource_id=organization.id,
                        outcome="success",
                        verification_source="backend",
                        event_details={
                            "assigned_user_id": str(auditor_id),
                            "organization_id": str(organization.id),
                            "assigned_role": "auditor",
                            "provisioned_by": "database_administrator",
                            "environment": "demo",
                        },
                    )

                    db.add(audit)

                    print("Auditor membership prepared.")
                    print("Audit record prepared.")

            print()
            print("=" * 60)
            print("AUDITOR PROVISIONING COMPLETED")
            print("=" * 60)
            print("User: Demo Auditor")
            print("Organization:", ORGANIZATION_NAME)
            print("Assigned role: auditor")
            print("Database transaction committed.")
            print("All provisioning checks passed.")

    finally:

        engine.dispose()


if __name__ == "__main__":

    provision_auditor()
