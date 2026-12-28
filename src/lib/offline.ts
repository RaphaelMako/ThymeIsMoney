// Shared by the server and the login page, so it must not import the database.

export const DATABASE_OFFLINE = "database_offline";

export const DATABASE_OFFLINE_MESSAGE =
  "Thyme can't reach its database. Open Docker, run “docker compose up -d” in the project folder, then try again.";
