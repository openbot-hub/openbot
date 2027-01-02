### Fixed

- A computer no longer shows as offline by mistake after an OpenBot server update when it had not sent live status yet, and a computer that disconnects right before a server restart still shows as offline.
- A remote session that starts or ends while team members change now ends reliably and stays ended. Before, a new session could stay open after a member was removed, or an ended session could become usable again.
- A removed or unrecognized computer now gets an immediate authorization error instead of repeated temporary server errors when it tries to connect.
- Live Activity updates on iPhone wait for an in-progress push token refresh instead of retrying with a rejected token, and keep using the valid token if a refresh fails.
- Credit balance changes and sign-outs during an account's first sync no longer show an outdated balance or keep a revoked sign-in active.
