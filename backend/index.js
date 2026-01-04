const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const db = require("./db");
const app = express();
app.use(cors());
app.use(express.json());


const uploadDir = path.join(__dirname, "public/images");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

app.use("/images", express.static(uploadDir));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "public/images/");
    },
    filename: (req, file, cb) => {

        cb(null, Date.now() + "-" + file.originalname);
    }
});

const upload = multer({ storage: storage });

const SECRET_KEY = "your_secret_key"; 

function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ message: "No token provided" });

    const token = authHeader.split(" ")[1];
    jwt.verify(token, SECRET_KEY, (err, decoded) => {
        if (err) return res.status(401).json({ message: "Invalid token" });
        req.admin = decoded;
        next();
    });
}

app.post("/api/admin/login", async (req, res) => {
    const { username, password } = req.body;
    try {
        const [rows] = await db.query("SELECT * FROM admins WHERE username = ?", [username]);
        if (rows.length === 0) return res.status(401).json({ message: "Invalid credentials" });

        const isValid = await bcrypt.compare(password, rows[0].password);
        if (!isValid) return res.status(401).json({ message: "Invalid credentials" });

        const token = jwt.sign({ id: rows[0].id, username }, SECRET_KEY, { expiresIn: "1h" });
        res.json({ token });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/categories", async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM categories ORDER BY id ASC");
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/categories-with-products", async (req, res) => {
    try {
        const [categories] = await db.query("SELECT * FROM categories ORDER BY id ASC");
        const categoriesWithProducts = await Promise.all(
            categories.map(async (cat) => {
                const [products] = await db.query(
                    "SELECT * FROM products WHERE category_id = ? ORDER BY id ASC",
                    [cat.id]
                );
                return { ...cat, products };
            })
        );
        res.json(categoriesWithProducts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


app.get("/api/products/:categoryId", async (req, res) => {
    const { categoryId } = req.params;
    try {
        const [rows] = await db.query(
            "SELECT * FROM products WHERE category_id = ? ORDER BY id ASC",
            [categoryId]
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/products", verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM products ORDER BY id ASC");
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/products", verifyToken, upload.single("image"), async (req, res) => {
    const { name, description, price, category_id } = req.body;
    const imageName = req.file ? req.file.filename : null;

    if (!imageName) {
        return res.status(400).json({ error: "Image file is required" });
    }

    try {
        await db.query(
            "INSERT INTO products (name, description, price, image, category_id) VALUES (?, ?, ?, ?, ?)",
            [name, description, price, imageName, category_id]
        );
        res.json({ message: "Product created successfully" });
    } catch (err) {
        console.error("DB Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.put("/api/products/:id", verifyToken, async (req, res) => {
    const { name, description, price, image, category_id } = req.body;
    const { id } = req.params;
    try {
        await db.query(
            "UPDATE products SET name=?, description=?, price=?, image=?, category_id=? WHERE id=?",
            [name, description, price, image, category_id, id]
        );
        res.json({ message: "Product updated" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete("/api/products/:id", verifyToken, async (req, res) => {
    const { id } = req.params;
    try {
        await db.query("DELETE FROM products WHERE id=?", [id]);
        res.json({ message: "Product deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/orders", async (req, res) => {
    const { user_name, user_phone, items, total } = req.body;
    try {
        const [result] = await db.query(
            "INSERT INTO orders (user_name, user_phone, items, total) VALUES (?, ?, ?, ?)",
            [user_name, user_phone, JSON.stringify(items), total]
        );
        res.json({ success: true, id: result.insertId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/orders", verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM orders ORDER BY created_at DESC");
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put("/api/orders/:id", verifyToken, async (req, res) => {
    const { status } = req.body;
    const { id } = req.params;
    try {
        await db.query("UPDATE orders SET status=? WHERE id=?", [status, id]);
        res.json({ message: "Order updated" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));