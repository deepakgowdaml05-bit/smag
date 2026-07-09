require("dotenv").config();

const express = require("express");
const http = require("http");
const path = require("path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const { Server } = require("socket.io");

const User = require("./models/user");
const Employee = require("./models/employee");
const Visitor = require("./models/visitor");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-key";

app.use(express.json());
app.use(cors({ origin: "*" }));
app.use(express.static(path.join(__dirname, "public")));

const connectToDatabase = async () => {
  try {
    const mongoUri = process.env.MONGO_URI;
    console.log("🔌 Attempting to connect to MongoDB...");
    console.log("📍 Connection string starts with:", mongoUri?.substring(0, 30) + "...");
    
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 20000,
      socketTimeoutMS: 45000,
    });
    console.log("✅ Connected to MongoDB successfully!");
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error.message);
    console.warn("⚠️ The app will continue, but database operations may fail.");
  }
};

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Access token missing" });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }

    req.user = user;
    next();
  });
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Server is running" });
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashedPassword });

    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: "1d" });

    res.status(201).json({ 
      message: "Account created successfully", 
      token, 
      user: { id: user._id, name: user.name, email: user.email, role: user.role } 
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: "Registration failed", error: error.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // Demo account (hardcoded for testing without database setup)
    if (email === "demo@test.com" && password === "demo123") {
      const token = jwt.sign({ id: "demo-user", email: email }, JWT_SECRET, { expiresIn: "1d" });
      return res.json({ 
        message: "Login successful", 
        token, 
        user: { id: "demo-user", name: "Demo Guard", email: email, role: "guard" } 
      });
    }

    if (email === "demoemp@test.com" && password === "demo123") {
      const token = jwt.sign({ id: "demo-emp", email: email }, JWT_SECRET, { expiresIn: "1d" });
      return res.json({ 
        message: "Login successful", 
        token, 
        user: { id: "demo-emp", name: "Demo Employee", email: email, role: "employee" } 
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: "1d" });
    res.json({ 
      message: "Login successful", 
      token, 
      user: { id: user._id, name: user.name, email: user.email, role: user.role } 
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Login failed", error: error.message });
  }
});

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Failed to load profile", error: error.message });
  }
});

// Public seed endpoint - no authentication required
app.get("/api/seed", async (req, res) => {
  try {
    console.log("🌱 Starting database seed...");
    
    const existingGuard = await User.findOne({ email: "guard@example.com" });
    if (!existingGuard) {
      const hashedPassword = await bcrypt.hash("123456", 10);
      await User.create({ name: "Guard One", email: "guard@example.com", password: hashedPassword, role: "guard" });
      console.log("✅ Created Guard One");
    }

    const existingEmployee = await User.findOne({ email: "employee@example.com" });
    if (!existingEmployee) {
      const hashedPassword = await bcrypt.hash("123456", 10);
      await User.create({ name: "Employee One", email: "employee@example.com", password: hashedPassword, role: "employee" });
      console.log("✅ Created Employee One");
    }

    const emp1 = await Employee.findOne({ email: "aarav@company.com" });
    if (!emp1) {
      await Employee.create({ name: "Aarav Sharma", department: "IT", email: "aarav@company.com" });
      console.log("✅ Created Aarav Sharma");
    }

    const emp2 = await Employee.findOne({ email: "priya@company.com" });
    if (!emp2) {
      await Employee.create({ name: "Priya Verma", department: "HR", email: "priya@company.com" });
      console.log("✅ Created Priya Verma");
    }

    const emp3 = await Employee.findOne({ email: "rajesh@company.com" });
    if (!emp3) {
      await Employee.create({ name: "Rajesh Kumar", department: "Finance", email: "rajesh@company.com" });
      console.log("✅ Created Rajesh Kumar");
    }

    // Verify employees were created
    const allEmployees = await Employee.find();
    console.log(`📊 Total employees in database: ${allEmployees.length}`);
    
    res.json({ 
      message: "Seed data ready", 
      employeesCreated: allEmployees.length,
      employees: allEmployees 
    });
  } catch (error) {
    console.error("Seeding error:", error);
    res.status(500).json({ message: "Seeding failed", error: error.message });
  }
});

app.get("/api/employees", authenticateToken, async (req, res) => {
  try {
    console.log("📋 Fetching employees...");
    const employees = await Employee.find();
    console.log(`✅ Found ${employees.length} employees`);
    res.json(employees);
  } catch (error) {
    console.error("Error fetching employees:", error);
    res.status(500).json({ message: "Unable to fetch employees", error: error.message });
  }
});

app.get("/api/visitors", authenticateToken, async (req, res) => {
  try {
    const visitors = await Visitor.find().populate("host", "name department email").sort({ createdAt: -1 });
    res.json(visitors);
  } catch (error) {
    console.error("Error fetching visitors:", error);
    res.status(500).json({ message: "Unable to fetch visitor passes", error: error.message });
  }
});

app.post("/api/visitors", authenticateToken, async (req, res) => {
  try {
    const { visitorName, visitorPhone, hostId, purpose, expectedEntryTime } = req.body;
    if (!visitorName || !visitorPhone || !hostId) {
      return res.status(400).json({ message: "Visitor name, phone and host are required" });
    }

    const visitor = await Visitor.create({ 
      visitorName, 
      visitorPhone, 
      host: hostId, 
      purpose, 
      expectedEntryTime, 
      status: "Pending" 
    });
    const populatedVisitor = await visitor.populate("host", "name department email");

    io.to(hostId.toString()).emit("visitor-request", populatedVisitor);
    res.status(201).json(populatedVisitor);
  } catch (error) {
    console.error("Error creating visitor:", error);
    res.status(500).json({ message: "Unable to register visitor", error: error.message });
  }
});

app.put("/api/visitors/:id/approve", authenticateToken, async (req, res) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    if (!visitor) {
      return res.status(404).json({ message: "Visitor not found" });
    }

    visitor.status = "Approved";
    visitor.approvedAt = new Date();
    await visitor.save();

    const populatedVisitor = await visitor.populate("host", "name department email");
    io.to(visitor.host.toString()).emit("visitor-approved", populatedVisitor);
    io.emit("visitor-status-updated", populatedVisitor);

    res.json(populatedVisitor);
  } catch (error) {
    console.error("Error approving visitor:", error);
    res.status(500).json({ message: "Unable to approve visitor", error: error.message });
  }
});

app.put("/api/visitors/:id/reject", authenticateToken, async (req, res) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    if (!visitor) {
      return res.status(404).json({ message: "Visitor not found" });
    }

    visitor.status = "Rejected";
    visitor.approvedAt = new Date();
    await visitor.save();

    const populatedVisitor = await visitor.populate("host", "name department email");
    io.to(visitor.host.toString()).emit("visitor-updated", populatedVisitor);
    io.emit("visitor-status-updated", populatedVisitor);

    res.json(populatedVisitor);
  } catch (error) {
    console.error("Error rejecting visitor:", error);
    res.status(500).json({ message: "Unable to reject visitor", error: error.message });
  }
});

io.on("connection", (socket) => {
  console.log("🔌 Socket connected:", socket.id);
  
  socket.on("join-host-room", ({ hostId }) => {
    if (hostId) {
      socket.join(hostId.toString());
      console.log(`✅ Socket ${socket.id} joined room ${hostId}`);
    }
  });

  socket.on("disconnect", () => {
    console.log("❌ Socket disconnected:", socket.id);
  });
});

connectToDatabase()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📍 API Base: http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ Failed to start server:", err);
    process.exit(1);
  });

