# Family Tree Tracker

Persistent family tree admin app with:
- `Express` backend
- `SQLite` database (`data/family-tree.db`)
- Browser UI for root setup, add/edit/delete people, partners, and descendants
- Profile images per person (URL or uploaded image stored in DB)

## Run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start server:
   ```bash
   npm start
   ```
3. Open:
   `http://localhost:3000`

## Notes

- Data is stored on disk in `data/family-tree.db`, so refresh and restart do not lose tree data.
- Use "Reset Tree From New Root" in the UI to wipe and start a new lineage.
- Profile image uploads are allowed up to 6MB per file in the UI.
