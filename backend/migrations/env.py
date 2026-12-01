
import os

from pathlib import Path
from logging.config import fileConfig

from alembic import context
from dotenv import dotenv_values
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

from app.core.database import Base

import app.models


config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)


BASE_DIR = Path(__file__).resolve().parents[1]

migration_env = dotenv_values(
    BASE_DIR / ".env.migrations"
)

migration_database_url = (
    os.environ.get("MIGRATION_DATABASE_URL")
    or migration_env.get("MIGRATION_DATABASE_URL")
)

if not migration_database_url:
    raise RuntimeError(
        "MIGRATION_DATABASE_URL is not configured."
    )


target_metadata = Base.metadata


# ==================================================
# TABLE FILTERING
# ==================================================

def include_name(name, type_, parent_names):

    if type_ == "table":

        table = target_metadata.tables.get(name)

        return (
            table is not None
            and not table.info.get("external", False)
        )

    return True


def include_object(
    obj,
    name,
    type_,
    reflected,
    compare_to,
):

    if (
        type_ == "table"
        and obj.info.get("external", False)
    ):
        return False

    return True


# ==================================================
# OFFLINE MIGRATIONS
# ==================================================

def run_migrations_offline():

    context.configure(
        url=migration_database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={
            "paramstyle": "named"
        },
        compare_type=True,
        include_schemas=False,
        include_name=include_name,
        include_object=include_object,
    )

    with context.begin_transaction():

        context.run_migrations()


# ==================================================
# ONLINE MIGRATIONS
# ==================================================

def run_migrations_online():

    migration_engine = create_engine(
        migration_database_url,
        poolclass=NullPool,
        connect_args={
            "connect_timeout": 10
        },
        hide_parameters=True,
    )

    try:

        with migration_engine.connect() as connection:

            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                compare_type=True,
                include_schemas=False,
                include_name=include_name,
                include_object=include_object,
            )

            with context.begin_transaction():

                context.run_migrations()

    finally:

        migration_engine.dispose()


if context.is_offline_mode():

    run_migrations_offline()

else:

    run_migrations_online()
