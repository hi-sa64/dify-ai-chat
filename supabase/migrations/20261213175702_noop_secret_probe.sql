/*
# No-op probe

1. Plain-English explanation
This migration makes no changes to the database. It exists only to re-trigger
a connection refresh while server function secrets propagate. It creates no
tables, changes no data, and alters no security settings.
*/

SELECT 1;