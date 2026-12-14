
import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Clock3, LogIn, LogOut, Users, CalendarDays,
  RefreshCw, Download, Wallet, UtensilsCrossed,
  UserPlus, Eye, Search, ShieldCheck
} from "lucide-react";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const money = n =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP"
  }).format(Number(n || 0));

const dateText = d =>
  new Date(d).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  });

const duration = (a, b) =>
  Math.max(0, (new Date(b || Date.now()) - new Date(a)) / 3600000);

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [entries, setEntries] = useState([]);
  const [staff, setStaff] = useState([]);

  const [tab, setTab] = useState("overview");
  const [selectedEmployee, setSelectedEmployee] = useState("all");
  const [search, setSearch] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");

  const [registerMode, setRegisterMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const configured = !!supabase;

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error) setMessage(error.message);
      setSession(data?.session || null);
      setLoading(false);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) setSession(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session) {
      load();
    } else {
      setProfile(null);
      setEntries([]);
      setStaff([]);
      setLoading(false);
    }
  }, [session]);

  async function load() {
    if (!supabase || !session) return;

    setLoading(true);

    const { data: p, error: pe } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

    if (pe) {
      setMessage(
        "Could not load your staff profile. Please contact your manager. " +
        pe.message
      );
      setLoading(false);
      return;
    }

    setProfile(p);

    const { data: e, error: ee } = await supabase
      .from("time_entries")
      .select("*")
      .order("clock_in", { ascending: false })
      .limit(500);

    if (ee) {
      setMessage(ee.message);
    } else {
      setEntries(e || []);
    }

    if (p.role === "manager") {
      const { data: s, error: se } = await supabase
        .from("profiles")
        .select("*")
        .order("full_name");

      if (se) {
        setMessage(se.message);
      } else {
        setStaff(s || []);
      }
    } else {
      setStaff([]);
    }

    setLoading(false);
  }

  async function signIn(ev) {
    ev.preventDefault();
    setBusy(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) setMessage(error.message);

    setBusy(false);
  }

  async function signUp(ev) {
    ev.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Your passwords do not match.");
      return;
    }

    if (!fullName.trim()) {
      setMessage("Please enter your full name.");
      return;
    }

    setBusy(true);

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim()
        }
      }
    });

    if (error) {
      setMessage(error.message);
    } else if (data.session) {
      setMessage("Account created successfully. Welcome to Chicking!");
    } else {
      setMessage(
        "Registration successful! Please check your email to confirm your account before signing in."
      );
      setRegisterMode(false);
      setPassword("");
      setConfirmPassword("");
    }

    setBusy(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setPassword("");
    setConfirmPassword("");
    setRegisterMode(false);
    setMessage("");
  }

  const myEntries = entries.filter(
    e => e.employee_id === session?.user?.id
  );

  const mineActive = myEntries.find(e => !e.clock_out);

  const staffMap = useMemo(
    () => Object.fromEntries(staff.map(s => [s.id, s])),
    [staff]
  );

  const visible = useMemo(() => {
    if (profile?.role !== "manager") return myEntries;

    if (selectedEmployee === "all") return entries;

    return entries.filter(
      e => e.employee_id === selectedEmployee
    );
  }, [profile, selectedEmployee, entries, myEntries]);

  const total = visible.reduce(
    (sum, e) => sum + duration(e.clock_in, e.clock_out),
    0
  );

  const selectedStaff = staffMap[selectedEmployee];

  const selectedPay = selectedStaff
    ? total * Number(selectedStaff.hourly_rate || 0)
    : 0;

  const currentlyWorking = entries.filter(
    e => !e.clock_out
  ).length;

  const filteredStaff = staff.filter(s => {
    const term = search.toLowerCase();

    return (
      (s.full_name || "").toLowerCase().includes(term) ||
      (s.email || "").toLowerCase().includes(term)
    );
  });

  async function punch() {
    if (busy) return;

    setBusy(true);
    setMessage("");

    if (mineActive) {
      const { error } = await supabase
        .from("time_entries")
        .update({
          clock_out: new Date().toISOString()
        })
        .eq("id", mineActive.id)
        .is("clock_out", null);

      if (error) setMessage(error.message);
    } else {
      const { error } = await supabase
        .from("time_entries")
        .insert({
          employee_id: session.user.id
        });

      if (error) setMessage(error.message);
    }

    await load();
    setBusy(false);
  }

  function exportCsv() {
    const rows = [
      [
        "Employee",
        "Email",
        "Clock in",
        "Clock out",
        "Hours",
        "Hourly rate",
        "Gross pay"
      ]
    ];

    visible
      .filter(e => e.clock_out)
      .forEach(e => {
        const p = staffMap[e.employee_id];
        const h = duration(e.clock_in, e.clock_out);
        const rate = Number(p?.hourly_rate || 0);

        rows.push([
          p?.full_name || "Staff member",
          p?.email || "",
          dateText(e.clock_in),
          dateText(e.clock_out),
          h.toFixed(2),
          rate.toFixed(2),
          (h * rate).toFixed(2)
        ]);
      });

    const csv = rows
      .map(row =>
        row.map(value =>
          `"${String(value ?? "").replaceAll('"', '""')}"`
        ).join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;"
    });

    const link = document.createElement("a");
    const objectUrl = URL.createObjectURL(blob);

    link.href = objectUrl;
    link.download =
      selectedEmployee === "all"
        ? "chicking-all-timesheets.csv"
        : "chicking-employee-timesheet.csv";

    link.click();
    URL.revokeObjectURL(objectUrl);
  }

  if (!configured) return <SetupMissing />;

  if (loading && !session) {
    return (
      <main className="center-page">
        <div className="spinner" />
        Loading Chicking Staff Portal...
      </main>
    );
  }

  if (!session) {
    return (
      <main className="login-wrap">
        <section className="login-card">
          <Brand />

          <p className="muted center">
            STAFF MANAGEMENT PORTAL
          </p>

          <div className="login-heading">
            <h1>
              {registerMode ? "Create your account" : "Welcome back"}
            </h1>

            <p className="muted">
              {registerMode
                ? "Register as a Chicking Wellingborough employee."
                : "Sign in with your staff account."}
            </p>
          </div>

          <form onSubmit={registerMode ? signUp : signIn}>
            {registerMode && (
              <label>
                Full name
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </label>
            )}

            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </label>

            {registerMode && (
              <label>
                Confirm password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your password"
                />
              </label>
            )}

            <button
              className="primary wide"
              type="submit"
              disabled={busy}
            >
              {busy ? (
                "Please wait..."
              ) : registerMode ? (
                <>
                  <UserPlus size={18} />
                  Create employee account
                </>
              ) : (
                <>
                  <LogIn size={18} />
                  Sign in
                </>
              )}
            </button>
          </form>

          {message && (
            <p className="notice">{message}</p>
          )}

          <div className="register-switch">
            {registerMode
              ? "Already have an account?"
              : "New employee?"}

            <button
              type="button"
              className="text-button"
              onClick={() => {
                setRegisterMode(!registerMode);
                setMessage("");
                setPassword("");
                setConfirmPassword("");
              }}
            >
              {registerMode ? "Sign in" : "Create an account"}
            </button>
          </div>

          <div className="security-note">
            <ShieldCheck size={16} />
            <span>
              Employee registration only. Manager accounts are
              created by an authorised administrator.
            </span>
          </div>
        </section>
      </main>
    );
  }

  if (loading || !profile) {
    return (
      <main className="center-page">
        <div className="spinner" />
        Loading your staff profile...
        {message && <p className="notice">{message}</p>}
      </main>
    );
  }

  const isManager = profile.role === "manager";

  return (
    <div className="app">
      <header className="topbar">
        <Brand compact />

        <div className="user">
          <div className="user-info">
            <strong>{profile.full_name}</strong>
            <span>{profile.email}</span>
          </div>

          <span className="role">{profile.role}</span>

          <button className="ghost" onClick={signOut}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </header>

      <main className="container">
        <div className="welcome">
          <div>
            <p className="eyebrow">
              CHICKING WELLINGBOROUGH
            </p>

            <h1>
              {isManager ? "Manager dashboard" : "Your shift"}
            </h1>

            <p className="muted">
              {new Date().toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
              })}
            </p>
          </div>

          <button className="ghost" onClick={load}>
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {message && (
          <p className="notice">{message}</p>
        )}

        {!isManager ? (
          <>
            <section className="clock-card">
              <div className="clock-icon">
                <Clock3 size={25} />
              </div>

              <p className="eyebrow light">
                YOUR CURRENT STATUS
              </p>

              <h2>
                {mineActive
                  ? "You are clocked in"
                  : "You are not clocked in"}
              </h2>

              {mineActive && (
                <p className="light">
                  Started {dateText(mineActive.clock_in)}
                </p>
              )}

              <button
                className={mineActive ? "clock-out" : "clock-in"}
                onClick={punch}
                disabled={busy}
              >
                {mineActive ? <LogOut /> : <LogIn />}
                {busy
                  ? "Please wait..."
                  : mineActive
                    ? "Clock out"
                    : "Clock in"}
              </button>

              <p className="light small">
                Use this when you start or finish your shift at work.
              </p>
            </section>

            <div className="stats">
              <Stat
                label="Recorded hours"
                value={`${total.toFixed(2)} h`}
                icon={<Clock3 />}
              />

              <Stat
                label="Shifts recorded"
                value={myEntries.length}
                icon={<CalendarDays />}
              />

              <Stat
                label="Hourly rate"
                value={money(profile.hourly_rate)}
                icon={<Wallet />}
              />
            </div>

            <section className="panel">
              <h2>My recent shifts</h2>

              <EntryTable
                entries={myEntries}
                staffMap={{ [profile.id]: profile }}
                employeeMode
              />
            </section>
          </>
        ) : (
          <>
            <div className="stats">
              <Stat
                label="Staff accounts"
                value={staff.length}
                icon={<Users />}
              />

              <Stat
                label="Currently clocked in"
                value={currentlyWorking}
                icon={<Clock3 />}
              />

              <Stat
                label="Recorded hours"
                value={`${entries.reduce(
                  (sum, e) =>
                    sum + duration(e.clock_in, e.clock_out),
                  0
                ).toFixed(2)} h`}
                icon={<CalendarDays />}
              />
            </div>

            <nav className="tabs">
              <button
                className={tab === "overview" ? "selected" : ""}
                onClick={() => setTab("overview")}
              >
                <CalendarDays size={16} />
                Timesheets
              </button>

              <button
                className={tab === "staff" ? "selected" : ""}
                onClick={() => setTab("staff")}
              >
                <Users size={16} />
                Employees
              </button>
            </nav>

            {tab === "overview" ? (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Staff time records</h2>
                    <p className="muted small">
                      View all shifts or select an individual employee.
                    </p>
                  </div>

                  <button
                    className="secondary"
                    onClick={exportCsv}
                  >
                    <Download size={16} />
                    Export CSV
                  </button>
                </div>

                <label className="employee-selector">
                  Select employee

                  <select
                    value={selectedEmployee}
                    onChange={e =>
                      setSelectedEmployee(e.target.value)
                    }
                  >
                    <option value="all">All employees</option>

                    {staff
                      .filter(s => s.role === "employee")
                      .map(s => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.email})
                        </option>
                      ))}
                  </select>
                </label>

                {selectedEmployee !== "all" && (
                  <div className="employee-summary">
                    <div>
                      <p className="eyebrow">
                        EMPLOYEE DETAILS
                      </p>

                      <h3>
                        {selectedStaff?.full_name || "Employee"}
                      </h3>

                      <p className="muted small">
                        {selectedStaff?.email}
                      </p>

                      <p className="muted small">
                        Hourly rate: {money(selectedStaff?.hourly_rate)}
                      </p>
                    </div>

                    <div className="stats">
                      <Stat
                        label="Total hours"
                        value={`${total.toFixed(2)} h`}
                        icon={<Clock3 />}
                      />

                      <Stat
                        label="Shifts"
                        value={visible.length}
                        icon={<CalendarDays />}
                      />

                      <Stat
                        label="Estimated gross pay"
                        value={money(selectedPay)}
                        icon={<Wallet />}
                      />
                    </div>
                  </div>
                )}

                {selectedEmployee === "all" && (
                  <p className="muted small">
                    Showing records for all employees.
                  </p>
                )}

                <EntryTable
                  entries={visible}
                  staffMap={staffMap}
                />
              </section>
            ) : (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Employees & hourly rates</h2>
                    <p className="muted small">
                      All registered staff accounts.
                    </p>
                  </div>

                  <span className="role">
                    {staff.filter(s => s.role === "employee").length} employees
                  </span>
                </div>

                <div className="search-box">
                  <Search size={17} />

                  <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search employee name or email..."
                  />
                </div>

                <div className="staff-list">
                  {filteredStaff
                    .filter(s => s.role === "employee")
                    .map(s => {
                      const activeShift = entries.some(
                        e => e.employee_id === s.id && !e.clock_out
                      );

                      return (
                        <div className="staff-row" key={s.id}>
                          <div className="staff-person">
                            <div className="avatar">
                              {(s.full_name || "E")
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div>
                              <b>{s.full_name}</b>
                              <small>{s.email}</small>

                              <span className={
                                activeShift
                                  ? "status-working"
                                  : "status-off"
                              }>
                                {activeShift
                                  ? "Currently working"
                                  : "Not clocked in"}
                              </span>
                            </div>
                          </div>

                          <div className="staff-actions">
                            <b>{money(s.hourly_rate)}/hr</b>

                            <button
                              className="secondary"
                              onClick={() => {
                                setSelectedEmployee(s.id);
                                setTab("overview");
                              }}
                            >
                              <Eye size={15} />
                              View
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  {filteredStaff.filter(
                    s => s.role === "employee"
                  ).length === 0 && (
                    <p className="empty">
                      No employees found.
                    </p>
                  )}
                </div>

                <div className="admin-note">
                  <ShieldCheck size={18} />
                  <div>
                    <b>Account administration</b>
                    <p>
                      New employees can register using the login page.
                      Manager accounts and pay-rate changes must be
                      managed through authorised administration.
                    </p>
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        <footer>
          Chicking Wellingborough · Staff portal · Times shown in UK local time
        </footer>
      </main>
    </div>
  );
}

function Brand({ compact = false }) {
  return (
    <div className="brand">
      <div className="brand-mark">
        <UtensilsCrossed size={compact ? 20 : 25} />
      </div>

      <div>
        <strong>CHICKING</strong>
        <span>WELLINGBOROUGH</span>
        {!compact && <em>STAFF PORTAL</em>}
      </div>
    </div>
  );
}

function Stat({ label, value, icon }) {
  return (
    <div className="stat">
      <div className="stat-icon">{icon}</div>

      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

function EntryTable({ entries, staffMap, employeeMode = false }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {!employeeMode && <th>Employee</th>}
            <th>Clock in</th>
            <th>Clock out</th>
            <th>Hours</th>
            {!employeeMode && <th>Gross pay*</th>}
          </tr>
        </thead>

        <tbody>
          {entries.length === 0 ? (
            <tr>
              <td
                colSpan={employeeMode ? 4 : 5}
                className="empty"
              >
                No shifts recorded yet.
              </td>
            </tr>
          ) : (
            entries.map(e => {
              const p = staffMap[e.employee_id];
              const h = duration(e.clock_in, e.clock_out);

              return (
                <tr key={e.id}>
                  {!employeeMode && (
                    <td>{p?.full_name || "Staff member"}</td>
                  )}

                  <td>{dateText(e.clock_in)}</td>

                  <td>
                    {e.clock_out
                      ? dateText(e.clock_out)
                      : <span className="live">Working</span>}
                  </td>

                  <td>{h.toFixed(2)} h</td>

                  {!employeeMode && (
                    <td>
                      {p?.hourly_rate
                        ? money(h * Number(p.hourly_rate))
                        : "—"}
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function SetupMissing() {
  return (
    <main className="login-wrap">
      <section className="login-card">
        <Brand />
        <h1>Connect your staff portal</h1>

        <p>
          Add your Supabase project URL and public anon key
          to your .env file, then restart the application.
          Follow SETUP.md.
        </p>
      </section>
    </main>
  );
}
