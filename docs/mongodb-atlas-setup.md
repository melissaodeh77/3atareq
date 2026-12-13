# MongoDB Atlas development setup

This workspace uses the provisioned free `3atareq-dev` cluster in the `3atareq` project. The authenticated connection and a read-only MongoDB transaction were verified for `atareeq_dev`. The application database user is scoped to that database and cluster. Indexes and the illustrative catalog were applied to the development deployment.

Use a dedicated Atlas project named `3atareq` and an M0 development cluster named `3atareq-dev`. Reuse a matching development deployment if one already exists. The backend database name is `atareeq_dev`. [Create an Atlas Free cluster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/)

1. Sign in to Atlas and select the organization intended for this project.
2. Create or open the `3atareq` project. Select **Free (M0)** when creating its development cluster and choose an available nearby region. Keep sample data disabled.
3. Add the development machine's current public IP to **IP Access List** as a single address. Update that entry when the address changes. [Atlas connection prerequisites](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/?interface=atlas-ui)
4. Create a dedicated database user, such as `atareeq-app-dev`, with `readWrite` on `atareeq_dev`. Restrict the user to the development cluster where Atlas supports that setting. Use a generated password and save it privately. [Atlas database users](https://www.mongodb.com/docs/atlas/tutorial/create-mongodb-user-for-cluster/)
5. Select **Connect → Drivers → Node.js** and copy the SRV connection string into the local `backend/.env` file. Substitute the database username and password. Percent-encode reserved characters in the credentials. Leave `MONGODB_DB_NAME=atareeq_dev`. [Connect with a driver](https://www.mongodb.com/docs/atlas/driver-connection/)

```dotenv
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/
MONGODB_DB_NAME=atareeq_dev
```

`backend/.env` is ignored by Git. `backend/.env.example` is the non-secret template. Keep database credentials in the backend environment. A read-only connectivity check should verify authentication and replica-set or sharded topology before running transaction tests. Automated integration tests use a separate isolated database.
