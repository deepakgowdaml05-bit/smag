import React, { useEffect, useMemo, useState } from "react";
import io from "socket.io-client";

const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;

const defaultAuth = { token: null, user: null };

function App() {
  const [auth, setAuth] = useState(defaultAuth);
  const [view, setView] = useState("login");
  const [employees, setEmployees] = useState([]);
  const [visitors, setVisitors] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [guardForm, setGuardForm] = useState({ visitorName: "", visitorPhone: "", hostId: "", purpose: "", expectedEntryTime: "" });
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const socket = useMemo(() => io(API_BASE, { autoConnect: false }), []);

  useEffect(() => {
    const saved = localStorage.getItem("capstoneAuth");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setAuth(parsed);
        setView("dashboard");
      } catch (e) {
        console.error("Failed to parse saved auth:", e);
        localStorage.removeItem("capstoneAuth");
      }
    }
  }, []);

  useEffect(() => {
    if (!auth.token || !auth.user) return;
    
    socket.auth = { token: auth.token };
    socket.connect();

    if (auth.user.role === "employee") {
      socket.emit("join-host-room", { hostId: auth.user.employeeId || auth.user.id });
    }

    socket.on("visitor-request", (visitor) => {
      console.log("📬 New visitor request:", visitor);
      setPendingRequests((prev) => [visitor, ...prev]);
    });

    socket.on("visitor-approved", (visitor) => {
      console.log("✅ Visitor approved:", visitor);
      setVisitors((prev) => [visitor, ...prev.filter((item) => item._id !== visitor._id)]);
      setPendingRequests((prev) => prev.filter((item) => item._id !== visitor._id));
    });

    socket.on("visitor-status-updated", (visitor) => {
      console.log("🔄 Visitor status updated:", visitor);
      setVisitors((prev) => [visitor, ...prev.filter((item) => item._id !== visitor._id)]);
      setPendingRequests((prev) => prev.filter((item) => item._id !== visitor._id));
    });

    return () => {
      socket.off("visitor-request");
      socket.off("visitor-approved");
      socket.off("visitor-status-updated");
      socket.disconnect();
    };
  }, [auth, socket]);

  useEffect(() => {
    if (auth.token) {
      setLoading(true);
      setError("");
      
      // Fetch employees
      fetch(`${API_BASE}/api/employees`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((data) => {
          console.log("✅ Employees loaded:", data);
          setEmployees(Array.isArray(data) ? data : []);
        })
        .catch((err) => {
          console.error("❌ Error loading employees:", err);
          setError(`Failed to load employees: ${err.message}`);
        });

      // Fetch visitors
      fetch(`${API_BASE}/api/visitors`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((data) => {
          console.log("✅ Visitors loaded:", data);
          setVisitors(Array.isArray(data) ? data : []);
        })
        .catch((err) => {
          console.error("❌ Error loading visitors:", err);
          setError(`Failed to load visitors: ${err.message}`);
        })
        .finally(() => setLoading(false));
    }
  }, [auth]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const data = await res.json();
      
      if (res.ok) {
        const authData = { token: data.token, user: data.user };
        setAuth(authData);
        localStorage.setItem("capstoneAuth", JSON.stringify(authData));
        setView("dashboard");
        setLoginForm({ email: "", password: "" });
      } else {
        setError(data.message || "Login failed");
      }
    } catch (err) {
      setError(`Login error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleVisitorSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    
    try {
      const res = await fetch(`${API_BASE}/api/visitors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
        body: JSON.stringify(guardForm),
      });
      const data = await res.json();
      
      if (res.ok) {
        console.log("✅ Visitor registered:", data);
        setVisitors((prev) => [data, ...prev]);
        setGuardForm({ visitorName: "", visitorPhone: "", hostId: "", purpose: "", expectedEntryTime: "" });
        alert("✅ Visitor registered. Awaiting employee approval.");
      } else {
        setError(data.message || "Unable to register visitor");
      }
    } catch (err) {
      setError(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const approveRequest = async (visitorId) => {
    try {
      const res = await fetch(`${API_BASE}/api/visitors/${visitorId}/approve`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.message || "Unable to approve request");
      } else {
        console.log("✅ Visitor approved");
      }
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const rejectRequest = async (visitorId) => {
    try {
      const res = await fetch(`${API_BASE}/api/visitors/${visitorId}/reject`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.message || "Unable to reject request");
      } else {
        console.log("✅ Visitor rejected");
      }
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const logout = () => {
    localStorage.removeItem("capstoneAuth");
    setAuth(defaultAuth);
    setView("login");
    setError("");
  };

  if (view === "login") {
    return (
      <div className="auth-shell">
        <div className="auth-container">
          <h1>🏢 Lobby Access Dashboard</h1>
          <form onSubmit={handleLogin} className="card auth-card">
            <label>
              Email
              <input 
                type="email" 
                value={loginForm.email} 
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} 
                required 
                disabled={loading}
              />
            </label>
            <label>
              Password
              <input 
                type="password" 
                value={loginForm.password} 
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} 
                required 
                disabled={loading}
              />
            </label>
            {error && <div className="error-message">❌ {error}</div>}
            <button type="submit" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>
            <div className="demo-info">
              <p><strong>Demo Accounts:</strong></p>
              <p>👮 Guard: demo@test.com / demo123</p>
              <p>👨‍💼 Employee: demoemp@test.com / demo123</p>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>🎫 Visitor Pass & Lobby Management</h1>
          <p>Signed in as <strong>{auth.user.name}</strong> ({auth.user.role})</p>
        </div>
        <button onClick={logout}>Logout</button>
      </header>

      {error && <div className="error-banner">❌ {error}</div>}

      <main>
        {auth.user.role === "guard" ? (
          <section className="panel">
            <h2>📝 Register Visitor</h2>
            <form onSubmit={handleVisitorSubmit} className="card form-card">
              <label>
                Visitor name
                <input 
                  type="text" 
                  value={guardForm.visitorName} 
                  onChange={(e) => setGuardForm({ ...guardForm, visitorName: e.target.value })} 
                  required 
                  disabled={loading}
                />
              </label>
              <label>
                Phone
                <input 
                  type="text" 
                  value={guardForm.visitorPhone} 
                  onChange={(e) => setGuardForm({ ...guardForm, visitorPhone: e.target.value })} 
                  required 
                  disabled={loading}
                />
              </label>
              <label>
                Host employee
                <select 
                  value={guardForm.hostId} 
                  onChange={(e) => setGuardForm({ ...guardForm, hostId: e.target.value })} 
                  required 
                  disabled={loading || employees.length === 0}
                >
                  <option value="">
                    {loading ? "Loading employees..." : employees.length === 0 ? "No employees available" : "Select host"}
                  </option>
                  {employees.map((employee) => (
                    <option key={employee._id} value={employee._id}>
                      {employee.name} ({employee.department})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Purpose
                <input 
                  type="text" 
                  value={guardForm.purpose} 
                  onChange={(e) => setGuardForm({ ...guardForm, purpose: e.target.value })} 
                  disabled={loading}
                />
              </label>
              <label>
                Expected entry time
                <input 
                  type="time" 
                  value={guardForm.expectedEntryTime} 
                  onChange={(e) => setGuardForm({ ...guardForm, expectedEntryTime: e.target.value })} 
                  disabled={loading}
                />
              </label>
              <button type="submit" disabled={loading || employees.length === 0}>
                {loading ? "Submitting..." : "Send for approval"}
              </button>
              {employees.length === 0 && (
                <p className="info-text">⚠️ No employees available. Please contact administrator.</p>
              )}
            </form>
          </section>
        ) : (
          <section className="panel">
            <h2>📬 Pending Approvals</h2>
            <div className="pending-list">
              {pendingRequests.length === 0 ? (
                <p className="empty-state">✅ No pending visitor requests.</p>
              ) : (
                pendingRequests.map((visitor) => (
                  <div key={visitor._id} className="card request-card">
                    <p><strong>👤 {visitor.visitorName}</strong> wants to visit.</p>
                    <p>📱 Phone: {visitor.visitorPhone}</p>
                    <p>📌 Purpose: {visitor.purpose || "N/A"}</p>
                    <p>🏷️ Status: <strong>{visitor.status}</strong></p>
                    <div className="actions">
                      <button onClick={() => approveRequest(visitor._id)} className="approve">✅ Approve</button>
                      <button className="reject" onClick={() => rejectRequest(visitor._id)}>❌ Reject</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        <section className="panel">
          <h2>📋 Visitor Pass Log</h2>
          <div className="table-card">
            {visitors.length === 0 ? (
              <p className="empty-state">No visitor records yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Visitor</th>
                    <th>Host</th>
                    <th>Purpose</th>
                    <th>Status</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {visitors.map((visitor) => (
                    <tr key={visitor._id}>
                      <td>{visitor.visitorName}</td>
                      <td>{visitor.host?.name || "Unknown"}</td>
                      <td>{visitor.purpose || "-"}</td>
                      <td><strong>{visitor.status}</strong></td>
                      <td>{new Date(visitor.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;

