## Ops & Control Plane Endpoints

Certain endpoints are reserved for system operations such as
health checks and controlled assessment runs.

These endpoints:
- Are not accessible via API keys
- Are not accessible to users
- Require an ops-only secret

They exist to support system reliability, not consumer access.
