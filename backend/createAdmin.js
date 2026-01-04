const bcrypt = require("bcrypt");
const db = require("./db");

async function createAdmin() {
  const username = "admin";   
  const password = "123456";      

  const hashedPassword = await bcrypt.hash(password, 10);

  await db.query(
    "INSERT INTO admins (username, password) VALUES (?, ?)",
    [username, hashedPassword]
  );

  console.log("Admin created successfully!");
  process.exit(); 
}

createAdmin();
