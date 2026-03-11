const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_IMAGE_DATA_URL_LENGTH = 10_000_000;

const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "family-tree.db");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function withTransaction(work) {
  try {
    await run("BEGIN");
    const result = await work();
    await run("COMMIT");
    return result;
  } catch (error) {
    try {
      await run("ROLLBACK");
    } catch (rollbackErr) {
      console.error("Rollback failed:", rollbackErr);
    }
    throw error;
  }
}

function slugify(value, fallback = "person") {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function sanitizeImageUrl(value) {
  const image = String(value || "").trim();
  if (!image) return "";
  if (image.startsWith("data:image/")) {
    if (image.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error("Profile image is too large.");
    }
    return image;
  }
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }
  return "";
}

async function uniqueId(table, base, fallbackPrefix) {
  const primary = slugify(base, fallbackPrefix);
  let candidate = primary;
  let count = 2;
  while (
    (await get(`SELECT id FROM ${table} WHERE id = ?`, [candidate])) ||
    (table === "people" && (await get(`SELECT child_id FROM family_children WHERE child_id = ?`, [candidate])))
  ) {
    candidate = `${primary}-${count}`;
    count += 1;
  }
  return candidate;
}

async function createPerson(data) {
  const id = await uniqueId("people", data.name, `person-${crypto.randomUUID().slice(0, 8)}`);
  const person = {
    id,
    name: String(data.name || "").trim() || "Unnamed",
    gender: data.gender === "female" ? "female" : "male",
    born: String(data.born || "").trim(),
    location: String(data.location || "").trim(),
    bio: String(data.bio || "").trim(),
    image_url: sanitizeImageUrl(data.imageUrl),
    partner_id: null,
    parent_family_id: null,
    own_family_id: null
  };
  await run(
    `INSERT INTO people (id, name, gender, born, location, bio, image_url, partner_id, parent_family_id, own_family_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      person.id,
      person.name,
      person.gender,
      person.born,
      person.location,
      person.bio,
      person.image_url,
      person.partner_id,
      person.parent_family_id,
      person.own_family_id
    ]
  );
  return person.id;
}

async function createFamily(fatherId, motherId) {
  const familyId = await uniqueId("families", "family", `family-${crypto.randomUUID().slice(0, 8)}`);
  await run(`INSERT INTO families (id, father_id, mother_id) VALUES (?, ?, ?)`, [
    familyId,
    fatherId || null,
    motherId || null
  ]);
  if (fatherId) {
    await run(`UPDATE people SET partner_id = ?, own_family_id = ? WHERE id = ?`, [motherId || null, familyId, fatherId]);
  }
  if (motherId) {
    await run(`UPDATE people SET partner_id = ?, own_family_id = ? WHERE id = ?`, [fatherId || null, familyId, motherId]);
  }
  return familyId;
}

async function getRootFamilyId() {
  const row = await get(`SELECT value FROM metadata WHERE key = 'root_family_id'`);
  return row ? row.value : null;
}

async function setRootFamilyId(familyId) {
  await run(
    `INSERT INTO metadata (key, value) VALUES ('root_family_id', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [familyId]
  );
}

async function buildSnapshot() {
  const peopleRows = await all(`SELECT * FROM people`);
  const familyRows = await all(`SELECT * FROM families`);
  const childRows = await all(`SELECT family_id, child_id FROM family_children ORDER BY position ASC`);
  const rootFamilyId = await getRootFamilyId();

  const people = {};
  for (const row of peopleRows) {
    people[row.id] = {
      id: row.id,
      name: row.name,
      gender: row.gender,
      born: row.born || "",
      location: row.location || "",
      bio: row.bio || "",
      imageUrl: row.image_url || "",
      partnerId: row.partner_id || "",
      parentFamilyId: row.parent_family_id || "",
      ownFamilyId: row.own_family_id || ""
    };
  }

  const families = {};
  for (const row of familyRows) {
    families[row.id] = {
      id: row.id,
      fatherId: row.father_id || "",
      motherId: row.mother_id || "",
      children: []
    };
  }
  for (const row of childRows) {
    if (families[row.family_id]) {
      families[row.family_id].children.push(row.child_id);
    }
  }

  return { rootFamilyId: rootFamilyId || "", people, families };
}

async function collectBranchIds(startPersonId) {
  const peopleSet = new Set();
  const familySet = new Set();

  async function walkPerson(personId) {
    if (!personId || peopleSet.has(personId)) return;
    const person = await get(`SELECT * FROM people WHERE id = ?`, [personId]);
    if (!person) return;
    peopleSet.add(person.id);
    if (person.own_family_id) {
      await walkFamily(person.own_family_id);
    }
  }

  async function walkFamily(familyId) {
    if (!familyId || familySet.has(familyId)) return;
    const family = await get(`SELECT * FROM families WHERE id = ?`, [familyId]);
    if (!family) return;
    familySet.add(family.id);
    if (family.father_id) await walkPerson(family.father_id);
    if (family.mother_id) await walkPerson(family.mother_id);
    const children = await all(`SELECT child_id FROM family_children WHERE family_id = ?`, [family.id]);
    for (const row of children) {
      await walkPerson(row.child_id);
    }
  }

  await walkPerson(startPersonId);
  return { peopleSet, familySet };
}

async function initDb() {
  await run("PRAGMA foreign_keys = ON");

  await run(`
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
      born TEXT DEFAULT '',
      location TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      partner_id TEXT,
      parent_family_id TEXT,
      own_family_id TEXT
    )
  `);
  const peopleColumns = await all(`PRAGMA table_info(people)`);
  if (!peopleColumns.some((col) => col.name === "image_url")) {
    await run(`ALTER TABLE people ADD COLUMN image_url TEXT DEFAULT ''`);
  }

  await run(`
    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      father_id TEXT,
      mother_id TEXT
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS family_children (
      family_id TEXT NOT NULL,
      child_id TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (family_id, child_id)
    )
  `);
  await run(`
    DELETE FROM family_children
    WHERE family_id NOT IN (SELECT id FROM families)
       OR child_id NOT IN (SELECT id FROM people)
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);
}

app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(process.cwd(), "public")));

app.get("/api/tree", async (req, res, next) => {
  try {
    const snapshot = await buildSnapshot();
    res.json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.post("/api/root", async (req, res, next) => {
  try {
    const manName = String(req.body.manName || "").trim();
    const womanName = String(req.body.womanName || "").trim();
    if (!manName || !womanName) {
      return res.status(400).json({ error: "Both root names are required." });
    }

    await withTransaction(async () => {
      await run(`DELETE FROM family_children`);
      await run(`DELETE FROM families`);
      await run(`DELETE FROM people`);
      await run(`DELETE FROM metadata WHERE key = 'root_family_id'`);

      const manId = await createPerson({ name: manName, gender: "male" });
      const womanId = await createPerson({ name: womanName, gender: "female" });
      const rootFamilyId = await createFamily(manId, womanId);
      await setRootFamilyId(rootFamilyId);
    });

    const snapshot = await buildSnapshot();
    res.status(201).json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.put("/api/people/:id", async (req, res, next) => {
  try {
    const person = await get(`SELECT id FROM people WHERE id = ?`, [req.params.id]);
    if (!person) return res.status(404).json({ error: "Person not found." });

    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Name is required." });

    await run(
      `UPDATE people
       SET name = ?, gender = ?, born = ?, location = ?, bio = ?, image_url = ?
       WHERE id = ?`,
      [
        name,
        req.body.gender === "female" ? "female" : "male",
        String(req.body.born || "").trim(),
        String(req.body.location || "").trim(),
        String(req.body.bio || "").trim(),
        sanitizeImageUrl(req.body.imageUrl),
        req.params.id
      ]
    );

    const snapshot = await buildSnapshot();
    res.json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.post("/api/people/:id/partner", async (req, res, next) => {
  try {
    await withTransaction(async () => {
      const person = await get(`SELECT * FROM people WHERE id = ?`, [req.params.id]);
      if (!person) {
        const err = new Error("Person not found.");
        err.status = 404;
        throw err;
      }
      if (person.partner_id || person.own_family_id) {
        const err = new Error("This person already has a partner/family.");
        err.status = 400;
        throw err;
      }

      const partnerName = String(req.body.name || "").trim();
      if (!partnerName) {
        const err = new Error("Partner name is required.");
        err.status = 400;
        throw err;
      }

      const partnerId = await createPerson({
        name: partnerName,
        gender: req.body.gender === "female" ? "female" : "male",
        born: req.body.born || "",
        location: req.body.location || "",
        bio: req.body.bio || "",
        imageUrl: req.body.imageUrl || ""
      });

      const partner = await get(`SELECT * FROM people WHERE id = ?`, [partnerId]);
      const fatherId = person.gender === "male" ? person.id : partner.id;
      const motherId = person.gender === "female" ? person.id : partner.id;
      await createFamily(fatherId, motherId);
    });

    const snapshot = await buildSnapshot();
    res.status(201).json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.post("/api/families/:id/children", async (req, res, next) => {
  try {
    await withTransaction(async () => {
      const family = await get(`SELECT * FROM families WHERE id = ?`, [req.params.id]);
      if (!family) {
        const err = new Error("Family not found.");
        err.status = 404;
        throw err;
      }
      const childName = String(req.body.name || "").trim();
      if (!childName) {
        const err = new Error("Child name is required.");
        err.status = 400;
        throw err;
      }
      const childId = await createPerson({
        name: childName,
        gender: req.body.gender === "female" ? "female" : "male",
        born: req.body.born || "",
        location: req.body.location || "",
        bio: req.body.bio || "",
        imageUrl: req.body.imageUrl || ""
      });
      await run(`UPDATE people SET parent_family_id = ? WHERE id = ?`, [family.id, childId]);
      // Guard against stale orphan link rows from previous inconsistent states.
      await run(
        `DELETE FROM family_children
         WHERE family_id = ?
           AND child_id = ?
           AND child_id NOT IN (SELECT id FROM people)`,
        [family.id, childId]
      );
      const pos = await get(
        `SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM family_children WHERE family_id = ?`,
        [family.id]
      );
      await run(
        `INSERT INTO family_children (family_id, child_id, position) VALUES (?, ?, ?)`,
        [family.id, childId, pos.next_pos]
      );
    });

    const snapshot = await buildSnapshot();
    res.status(201).json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/people/:id/branch", async (req, res, next) => {
  try {
    await withTransaction(async () => {
      const person = await get(`SELECT * FROM people WHERE id = ?`, [req.params.id]);
      if (!person) {
        const err = new Error("Person not found.");
        err.status = 404;
        throw err;
      }

      const rootFamilyId = await getRootFamilyId();
      if (!rootFamilyId) {
        const err = new Error("Root family not initialized.");
        err.status = 400;
        throw err;
      }
      const rootFamily = await get(`SELECT * FROM families WHERE id = ?`, [rootFamilyId]);
      if (rootFamily && (rootFamily.father_id === person.id || rootFamily.mother_id === person.id)) {
        const err = new Error("Root people cannot be deleted.");
        err.status = 400;
        throw err;
      }

      const ownFamily = person.own_family_id
        ? await get(`SELECT * FROM families WHERE id = ?`, [person.own_family_id])
        : null;
      const partner = person.partner_id
        ? await get(`SELECT * FROM people WHERE id = ?`, [person.partner_id])
        : null;
      const sharedPartnerFamily =
        ownFamily &&
        partner &&
        (ownFamily.father_id === partner.id || ownFamily.mother_id === partner.id);

      // If deleting one partner in a couple, detach only this person.
      // Keep spouse and children records intact.
      if (sharedPartnerFamily) {
        if (person.parent_family_id) {
          await run(`DELETE FROM family_children WHERE family_id = ? AND child_id = ?`, [
            person.parent_family_id,
            person.id
          ]);
        }
        if (ownFamily.father_id === person.id) {
          await run(`UPDATE families SET father_id = NULL WHERE id = ?`, [ownFamily.id]);
        }
        if (ownFamily.mother_id === person.id) {
          await run(`UPDATE families SET mother_id = NULL WHERE id = ?`, [ownFamily.id]);
        }
        await run(`UPDATE people SET partner_id = NULL WHERE id = ?`, [partner.id]);
        await run(`DELETE FROM family_children WHERE child_id = ?`, [person.id]);
        await run(`DELETE FROM people WHERE id = ?`, [person.id]);

        await run(`
          UPDATE people
          SET partner_id = NULL
          WHERE partner_id IS NOT NULL
            AND partner_id NOT IN (SELECT id FROM people)
        `);
        await run(`
          UPDATE people
          SET parent_family_id = NULL
          WHERE parent_family_id IS NOT NULL
            AND parent_family_id NOT IN (SELECT id FROM families)
        `);
        await run(`
          UPDATE people
          SET own_family_id = NULL
          WHERE own_family_id IS NOT NULL
            AND own_family_id NOT IN (SELECT id FROM families)
        `);
        return;
      }

      if (person.parent_family_id) {
        await run(`DELETE FROM family_children WHERE family_id = ? AND child_id = ?`, [
          person.parent_family_id,
          person.id
        ]);
      }

      const { peopleSet, familySet } = await collectBranchIds(person.id);
      const familyIds = Array.from(familySet);
      const peopleIds = Array.from(peopleSet);

      for (const personId of peopleIds) {
        await run(`DELETE FROM family_children WHERE child_id = ?`, [personId]);
      }
      for (const familyId of familyIds) {
        await run(`DELETE FROM family_children WHERE family_id = ?`, [familyId]);
      }
      for (const familyId of familyIds) {
        await run(`DELETE FROM families WHERE id = ?`, [familyId]);
      }
      for (const personId of peopleIds) {
        await run(`DELETE FROM people WHERE id = ?`, [personId]);
      }

      await run(`
        UPDATE people
        SET partner_id = NULL
        WHERE partner_id IS NOT NULL
          AND partner_id NOT IN (SELECT id FROM people)
      `);
      await run(`
        UPDATE people
        SET parent_family_id = NULL
        WHERE parent_family_id IS NOT NULL
          AND parent_family_id NOT IN (SELECT id FROM families)
      `);
      await run(`
        UPDATE people
        SET own_family_id = NULL
        WHERE own_family_id IS NOT NULL
          AND own_family_id NOT IN (SELECT id FROM families)
      `);
    });

    const snapshot = await buildSnapshot();
    res.json(snapshot);
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "API route not found." });
  }
  return res.sendFile(path.join(process.cwd(), "public", "index.html"));
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status || 500;
  res.status(status).json({ error: error.message || "Server error." });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Family Tree app running on http://localhost:${PORT}`);
      console.log(`Database: ${dbPath}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize database:", error);
    process.exit(1);
  });
