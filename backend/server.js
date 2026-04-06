const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const cors = require('cors');

const {
  sequelize, Admin, Department, Faculty, Student,
  Subject, Timetable, Attendance, Notification
} = require('./models');
const { Op } = require('sequelize');

const app = express();
app.use(cors());
const PORT = 5000;
const JWT_SECRET = 'learntrack_secret_2026_secure';

app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// ROOT REDIRECT: Always start at Home
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));

// ═══════════════════════════════════════════════
// MIDDLEWARE
// ═══════════════════════════════════════════════
const verifyToken = (req, res, next) => {
  const header = req.headers['authorization'];
  if (!header) return res.status(403).json({ error: 'No token provided' });
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ error: 'Unauthorized' });
    req.userId = decoded.id;
    req.userRole = decoded.role;
    next();
  });
};

const isAdmin = (req, res, next) => {
  if (req.userRole !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
};

const isFacultyOrAdmin = (req, res, next) => {
  if (!['admin', 'faculty'].includes(req.userRole)) return res.status(403).json({ error: 'Access denied' });
  next();
};

// ═══════════════════════════════════════════════
// AUTH APIs
// ═══════════════════════════════════════════════
app.post('/api/auth/login', async (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password || !role) return res.status(400).json({ error: 'All fields required' });
  const Model = role === 'student' ? Student : role === 'faculty' ? Faculty : Admin;
  try {
    const user = await Model.findOne({ where: { email } });
    if (!user || !bcrypt.compareSync(password, user.password))
      return res.status(401).json({ error: 'Invalid email or password' });
    const idField = `${role}_id`;
    const token = jwt.sign({ id: user[idField], role }, JWT_SECRET, { expiresIn: '24h' });
    console.log(`[AUTH] Login Success: [${role}] ${email}`);
    res.json({ token, user: { id: user[idField], name: user.name, email, role } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Demo DB seed
app.post('/api/auth/init', async (req, res) => {
  try {
    // Departments
    const [cs] = await Department.findOrCreate({ where: { department_name: 'Computer Science' } });
    const [it] = await Department.findOrCreate({ where: { department_name: 'Information Technology' } });
    const [ec] = await Department.findOrCreate({ where: { department_name: 'Electronics' } });

    // Admin
    await Admin.findOrCreate({ where: { email: 'admin@college.local' }, defaults: { name: 'Super Admin', password: bcrypt.hashSync('admin123', 8) } });

    // Faculty
    const [fac] = await Faculty.findOrCreate({ where: { email: 'faculty@college.local' }, defaults: { name: 'Dr. Smith', mobile_number: '9876543210', password: bcrypt.hashSync('admin123', 8), department_id: cs.department_id } });
    const [fac2] = await Faculty.findOrCreate({ where: { email: 'faculty2@college.local' }, defaults: { name: 'Prof. Priya', mobile_number: '9876543211', password: bcrypt.hashSync('admin123', 8), department_id: it.department_id } });

    // Students
    const [stu] = await Student.findOrCreate({ where: { email: 'student@college.local' }, defaults: { name: 'John Doe', register_number: 'CS2021001', mobile_number: '9000000001', year: 2, section: 'A', password: bcrypt.hashSync('admin123', 8), department_id: cs.department_id } });
    const [stu2] = await Student.findOrCreate({ where: { email: 'student2@college.local' }, defaults: { name: 'Jane Smith', register_number: 'CS2021002', mobile_number: '9000000002', year: 2, section: 'A', password: bcrypt.hashSync('admin123', 8), department_id: cs.department_id } });
    const [stu3] = await Student.findOrCreate({ where: { email: 'student3@college.local' }, defaults: { name: 'Arjun Kumar', register_number: 'IT2021001', mobile_number: '9000000003', year: 2, section: 'B', password: bcrypt.hashSync('admin123', 8), department_id: it.department_id } });

    // Subjects
    const [ds] = await Subject.findOrCreate({ where: { subject_name: 'Data Structures' }, defaults: { subject_code: 'CS301', department_id: cs.department_id, faculty_id: fac.faculty_id } });
    const [os] = await Subject.findOrCreate({ where: { subject_name: 'Operating Systems' }, defaults: { subject_code: 'CS302', department_id: cs.department_id, faculty_id: fac.faculty_id } });
    const [dm] = await Subject.findOrCreate({ where: { subject_name: 'Discrete Mathematics' }, defaults: { subject_code: 'CS303', department_id: cs.department_id, faculty_id: fac.faculty_id } });
    const [dbms] = await Subject.findOrCreate({ where: { subject_name: 'Database Management' }, defaults: { subject_code: 'IT301', department_id: it.department_id, faculty_id: fac2.faculty_id } });

    // Timetable
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
    for (let d = 0; d < days.length; d++) {
      await Timetable.findOrCreate({ where: { department_id: cs.department_id, year: 2, section: 'A', day: days[d], hour: 1 }, defaults: { subject_id: ds.subject_id, faculty_id: fac.faculty_id, start_time: '09:00', end_time: '10:00' } });
      await Timetable.findOrCreate({ where: { department_id: cs.department_id, year: 2, section: 'A', day: days[d], hour: 2 }, defaults: { subject_id: os.subject_id, faculty_id: fac.faculty_id, start_time: '10:00', end_time: '11:00' } });
    }

    // Attendance (past 7 days)
    const statuses = ['Present','Present','Present','Absent','Present','Present','Present'];
    for (let i = 0; i < 7; i++) {
      const date = new Date(); date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      for (const s of [stu, stu2]) {
        await Attendance.findOrCreate({ where: { student_id: s.student_id, subject_id: ds.subject_id, date: dateStr, hour: 1 }, defaults: { status: statuses[i], faculty_id: fac.faculty_id } });
        await Attendance.findOrCreate({ where: { student_id: s.student_id, subject_id: os.subject_id, date: dateStr, hour: 2 }, defaults: { status: i === 2 ? 'Absent' : 'Present', faculty_id: fac.faculty_id } });
      }
    }

    // Notifications
    await Notification.findOrCreate({ where: { student_id: stu.student_id, message: 'Your attendance in Data Structures is at 85.7%. Maintain regularity to stay above 75%.' }, defaults: { type: 'warning' } });
    await Notification.findOrCreate({ where: { student_id: stu.student_id, message: 'Attendance has been marked for today\'s Data Structures class.' }, defaults: { type: 'info' } });

    res.json({ message: 'Demo database initialized successfully! Credentials: admin@college.local/admin123 | faculty@college.local/admin123 | student@college.local/admin123' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// ANALYTICS APIs
// ═══════════════════════════════════════════════
app.get('/api/analytics/overview', verifyToken, async (req, res) => {
  try {
    const [students, faculty, departments, subjects, totalAtt] = await Promise.all([
      Student.count(), Faculty.count(), Department.count(), Subject.count(), Attendance.count()
    ]);
    const presentCount = await Attendance.count({ where: { status: 'Present' } });
    const overallPct = totalAtt > 0 ? Math.round((presentCount / totalAtt) * 100) : 0;
    res.json({ stats: { students, faculty, departments, subjects, totalAtt, overallPct } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/low-attendance', verifyToken, async (req, res) => {
  try {
    const allStudents = await Student.findAll({ include: [{ model: Attendance, attributes: ['status'] }, Department] });
    const lowAttendance = allStudents.map(s => {
      const total = s.Attendances.length;
      const present = s.Attendances.filter(a => a.status === 'Present').length;
      const pct = total > 0 ? Math.round((present / total) * 100) : 100;
      return { student_id: s.student_id, name: s.name, register_number: s.register_number, department: s.Department?.department_name, email: s.email, pct, present, total };
    }).filter(s => s.pct < 75);
    res.json(lowAttendance);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/department', verifyToken, async (req, res) => {
  try {
    const depts = await Department.findAll({ include: [{ model: Student, include: [Attendance] }] });
    const data = depts.map(d => {
      let total = 0, present = 0;
      d.Students.forEach(s => { s.Attendances.forEach(a => { total++; if (a.status === 'Present') present++; }); });
      return { name: d.department_name, pct: total > 0 ? Math.round((present / total) * 100) : 0, students: d.Students.length };
    });
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/weekly-trend', verifyToken, async (req, res) => {
  try {
    const days = [];
    const studentFilter = req.user.role === 'student' ? { student_id: req.user.id } : {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      const recs = await Attendance.findAll({ where: { date: iso, ...studentFilter } });
      const pres = recs.filter(r => r.status === 'Present').length;
      days.push({ date: iso, pct: recs.length > 0 ? Math.round((pres / recs.length) * 100) : 0 });
    }
    res.json(days);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/subject-wise', verifyToken, async (req, res) => {
  try {
    const filter = req.user.role === 'faculty' ? { faculty_id: req.user.id } : {};
    const subjects = await Subject.findAll({ where: filter, include: [Attendance] });
    const data = subjects.map(s => {
      const pres = s.Attendances.filter(a => a.status === 'Present').length;
      return { name: s.subject_name, code: s.subject_code, pct: s.Attendances.length > 0 ? Math.round((pres / s.Attendances.length) * 100) : 0, total: s.Attendances.length };
    });
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/insights', verifyToken, async (req, res) => {
  try {
    const total = await Attendance.count();
    const present = await Attendance.count({ where: { status: 'Present' } });
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    const depts = await Department.findAll({ include: [{ model: Student, include: [Attendance] }] });
    const deptStats = depts.map(d => {
      let t=0, p=0; d.Students.forEach(s => { s.Attendances.forEach(a => { t++; if(a.status==='Present') p++; }); });
      return { name: d.department_name, pct: t > 0 ? Math.round((p / t) * 100) : 0 };
    }).sort((a,b) => b.pct - a.pct);
    const topDept = deptStats[0]?.name || 'N/A';
    const lowDept = deptStats[deptStats.length-1]?.name || 'N/A';
    const insights = [
      { type: 'success', title: 'Top Performer', text: `${topDept} has the highest engagement at ${deptStats[0]?.pct || 0}%.` },
      { type: 'info', title: 'System Pulse', text: `Overall campus attendance is currently at ${pct}%.` },
      { type: 'warning', title: 'Attention Needed', text: `${lowDept} is trailing at ${deptStats[deptStats.length-1]?.pct || 0}% this week.` }
    ];
    res.json(insights);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/daily-presence', verifyToken, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const records = await Attendance.findAll({
      where: { date: today },
      include: [Student, Subject],
      limit: 50,
      order: [['createdAt', 'DESC']]
    });
    res.json(records);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/compare-two-days', verifyToken, async (req, res) => {
  try {
    const getPct = async (offset) => {
      const d = new Date(); d.setDate(d.getDate() - offset);
      const iso = d.toISOString().split('T')[0];
      const recs = await Attendance.findAll({ where: { date: iso } });
      const pres = recs.filter(r => r.status === 'Present').length;
      return recs.length > 0 ? Math.round((pres / recs.length) * 100) : 0;
    };
    const today = await getPct(0);
    const yesterday = await getPct(1);
    const diff = today - yesterday;
    res.json({ today, yesterday, diff });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/subject-wise-2day', verifyToken, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1);
    const yesterdayIso = yesterday.toISOString().split('T')[0];
    
    const filter = req.user.role === 'faculty' ? { faculty_id: req.user.id } : {};
    const subjects = await Subject.findAll({ 
      where: filter, 
      include: [{ model: Attendance, where: { date: { [Op.or]: [today, yesterdayIso] } }, required: false }] 
    });
    
    const data = subjects.map(s => {
      const pres = s.Attendances.filter(a => a.status === 'Present').length;
      return { name: s.subject_name, code: s.subject_code, pct: s.Attendances.length > 0 ? Math.round((pres / s.Attendances.length) * 100) : 0 };
    });
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// DEPARTMENT APIs
// ═══════════════════════════════════════════════
app.get('/api/departments', verifyToken, async (req, res) => {
  try { res.json(await Department.findAll()); } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/departments', verifyToken, isAdmin, async (req, res) => {
  try {
    const { department_name } = req.body;
    if (!department_name) return res.status(400).json({ error: 'department_name required' });
    const dept = await Department.create({ department_name });
    res.status(201).json(dept);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/departments/:id', verifyToken, isAdmin, async (req, res) => {
  try { await Department.destroy({ where: { department_id: req.params.id } }); res.json({ message: 'Deleted' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// STUDENT APIs
// ═══════════════════════════════════════════════
app.get('/api/students', verifyToken, async (req, res) => {
  try {
    res.json(await Student.findAll({ attributes: { exclude: ['password'] }, include: [{ model: Department, attributes: ['department_name'] }] }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/students', verifyToken, isAdmin, async (req, res) => {
  try {
    const { name, email, password, register_number, mobile_number, year, section, department_id } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'name, email, password required' });
    const s = await Student.create({ name, email, register_number, mobile_number, year: year || 1, section: section || 'A', department_id, password: bcrypt.hashSync(password, 8) });
    res.status(201).json(s);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/students/:id', verifyToken, isAdmin, async (req, res) => {
  try {
    const { name, email, mobile_number, year, section, department_id } = req.body;
    await Student.update({ name, email, mobile_number, year, section, department_id }, { where: { student_id: req.params.id } });
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/students/:id', verifyToken, isAdmin, async (req, res) => {
  try { await Student.destroy({ where: { student_id: req.params.id } }); res.json({ message: 'Deleted' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// FACULTY APIs
// ═══════════════════════════════════════════════
app.get('/api/faculty', verifyToken, async (req, res) => {
  try {
    res.json(await Faculty.findAll({ attributes: { exclude: ['password'] }, include: [{ model: Department, attributes: ['department_name'] }] }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/faculty', verifyToken, isAdmin, async (req, res) => {
  try {
    const { name, email, password, mobile_number, department_id } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'name, email, password required' });
    const f = await Faculty.create({ name, email, mobile_number, department_id, password: bcrypt.hashSync(password, 8) });
    res.status(201).json(f);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/faculty/:id', verifyToken, isAdmin, async (req, res) => {
  try {
    const { name, email, mobile_number, department_id } = req.body;
    await Faculty.update({ name, email, mobile_number, department_id }, { where: { faculty_id: req.params.id } });
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/faculty/:id', verifyToken, isAdmin, async (req, res) => {
  try { await Faculty.destroy({ where: { faculty_id: req.params.id } }); res.json({ message: 'Deleted' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// SUBJECT APIs
// ═══════════════════════════════════════════════
app.get('/api/subjects', verifyToken, async (req, res) => {
  try {
    res.json(await Subject.findAll({ include: [{ model: Department, attributes: ['department_name'] }, { model: Faculty, as: 'assignedFaculty', attributes: ['name'] }] }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/subjects', verifyToken, isAdmin, async (req, res) => {
  try {
    const { subject_name, subject_code, department_id, faculty_id } = req.body;
    if (!subject_name) return res.status(400).json({ error: 'subject_name required' });
    const s = await Subject.create({ subject_name, subject_code, department_id, faculty_id });
    res.status(201).json(s);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/subjects/:id', verifyToken, isAdmin, async (req, res) => {
  try {
    await Subject.update(req.body, { where: { subject_id: req.params.id } });
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/subjects/:id', verifyToken, isAdmin, async (req, res) => {
  try { await Subject.destroy({ where: { subject_id: req.params.id } }); res.json({ message: 'Deleted' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// TIMETABLE APIs
// ═══════════════════════════════════════════════
app.get('/api/timetable', verifyToken, async (req, res) => {
  try {
    const { department_id, year, section } = req.query;
    const where = {};
    if (department_id) where.department_id = department_id;
    if (year) where.year = year;
    if (section) where.section = section;
    res.json(await Timetable.findAll({ where, include: [Department, Subject, Faculty], order: [['day','ASC'],['hour','ASC']] }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/timetable', verifyToken, isAdmin, async (req, res) => {
  try {
    const { department_id, year, section, subject_id, faculty_id, day, hour, start_time, end_time } = req.body;
    
    // UPSERT LOGIC: Find existing slot for the same group and time
    const existing = await Timetable.findOne({
      where: { department_id, year, section, day, hour }
    });

    if (existing) {
      await existing.update({ subject_id, faculty_id, start_time, end_time });
      console.log(`[TIMETABLE] Upsert: Updated slot ${day} Hr ${hour} for Dept ${department_id}`);
      return res.json(existing);
    }

    const t = await Timetable.create({ department_id, year, section, subject_id, faculty_id, day, hour, start_time, end_time });
    console.log(`[TIMETABLE] Upsert: Created new slot ${day} Hr ${hour} for Dept ${department_id}`);
    res.status(201).json(t);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/timetable/:id', verifyToken, isAdmin, async (req, res) => {
  try { await Timetable.destroy({ where: { timetable_id: req.params.id } }); res.json({ message: 'Deleted' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// ATTENDANCE APIs
// ═══════════════════════════════════════════════
app.post('/api/attendance/mark', verifyToken, isFacultyOrAdmin, async (req, res) => {
  try {
    const { entries, date, hour } = req.body; // entries: [{student_id, subject_id, status}]
    if (!entries || !Array.isArray(entries)) return res.status(400).json({ error: 'entries array required' });
    const today = date || new Date().toISOString().split('T')[0];
    console.log(`[ATTENDANCE] Marking: Date=${today}, Hr=${hour}, Count=${entries.length}`);
    let marked = 0;
    for (const e of entries) {
      const [rec, created] = await Attendance.findOrCreate({
        where: { student_id: e.student_id, subject_id: e.subject_id, date: today, hour: hour || 1 },
        defaults: { status: e.status, faculty_id: req.userId }
      });
      if (!created) await rec.update({ status: e.status });
      marked++;
    }
    res.json({ message: `Marked attendance for ${marked} students` });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/attendance/:id', verifyToken, isFacultyOrAdmin, async (req, res) => {
  try {
    await Attendance.update({ status: req.body.status }, { where: { attendance_id: req.params.id } });
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/attendance', verifyToken, async (req, res) => {
  try {
    const where = {};
    if (req.userRole === 'student') where.student_id = req.userId;
    if (req.query.student_id) where.student_id = req.query.student_id;
    if (req.query.subject_id) where.subject_id = req.query.subject_id;
    if (req.query.date) where.date = req.query.date;
    const records = await Attendance.findAll({
      where,
      include: [{ model: Student, attributes: ['name','register_number'] }, { model: Subject, attributes: ['subject_name','subject_code'] }, { model: Faculty, attributes: ['name'] }],
      order: [['date','DESC']]
    });
    res.json(records);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/attendance/report', verifyToken, async (req, res) => {
  try {
    const where = req.userRole === 'student' ? { student_id: req.userId } : {};
    const allStudents = await Student.findAll({ include: [{ model: Attendance, where: Object.keys(where).length ? where : undefined, required: false, include: [Subject] }, Department] });
    const report = allStudents.map(s => {
      const bySubject = {};
      s.Attendances.forEach(a => {
        const sub = a.Subject?.subject_name || 'General';
        if (!bySubject[sub]) bySubject[sub] = { present: 0, absent: 0, total: 0 };
        bySubject[sub].total++;
        a.status === 'Present' ? bySubject[sub].present++ : bySubject[sub].absent++;
      });
      const totalAll = s.Attendances.length;
      const presentAll = s.Attendances.filter(a => a.status === 'Present').length;
      return {
        student_id: s.student_id, name: s.name, register_number: s.register_number,
        department: s.Department?.department_name, email: s.email,
        overall_present: presentAll, overall_total: totalAll,
        overall_pct: totalAll > 0 ? Math.round((presentAll / totalAll) * 100) : 0,
        subjects: bySubject
      };
    });
    res.json(report);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// NOTIFICATIONS APIs
// ═══════════════════════════════════════════════
app.get('/api/notifications', verifyToken, async (req, res) => {
  try {
    const where = req.userRole === 'student' ? { student_id: req.userId } : {};
    const notifs = await Notification.findAll({ where, include: [{ model: Student, attributes: ['name'] }], order: [['created_at','DESC']] });
    res.json(notifs);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/notifications/:id/read', verifyToken, async (req, res) => {
  try { await Notification.update({ is_read: true }, { where: { notification_id: req.params.id } }); res.json({ message: 'Marked read' }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/notifications/read-all', verifyToken, async (req, res) => {
  try {
    const where = req.userRole === 'student' ? { student_id: req.userId } : {};
    await Notification.update({ is_read: true }, { where });
    res.json({ message: 'All marked read' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════
// REPORT EXPORT APIs
// ═══════════════════════════════════════════════

// Excel Export
app.get('/api/reports/excel', verifyToken, async (req, res) => {
  try {
    const where = req.userRole === 'student' ? { student_id: req.userId } : {};
    const records = await Attendance.findAll({
      where,
      include: [
        { model: Student, attributes: ['name','register_number'] }, 
        { model: Subject, attributes: ['subject_name'] }, 
        { model: Faculty, attributes: ['name'] }
      ],
      order: [['date','DESC']]
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'LearnTrack';
    const sheet = workbook.addWorksheet('Attendance Report');

    sheet.columns = [
      { header: 'Register No', key: 'reg', width: 16 },
      { header: 'Student Name', key: 'student', width: 22 },
      { header: 'Subject', key: 'subject', width: 24 },
      { header: 'Faculty', key: 'faculty', width: 20 },
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Hour', key: 'hour', width: 8 },
      { header: 'Status', key: 'status', width: 12 }
    ];

    // Style header row
    sheet.getRow(1).eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    records.forEach(r => {
      const row = sheet.addRow({
        reg: r.Student?.register_number || '',
        student: r.Student?.name || '',
        subject: r.Subject?.subject_name || '',
        faculty: r.Faculty?.name || '',
        date: r.date,
        hour: r.hour,
        status: r.status
      });
      const statusCell = row.getCell('status');
      statusCell.fill = {
        type: 'pattern', pattern: 'solid',
        fgColor: { argb: r.status === 'Present' ? 'FFD1FAE5' : 'FFFEE2E2' }
      };
      statusCell.font = { color: { argb: r.status === 'Present' ? 'FF065F46' : 'FF991B1B' }, bold: true };
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=attendance_report.xlsx');
    res.setHeader('Cache-Control', 'no-cache');
    
    await workbook.xlsx.write(res);
  } catch (e) { 
    console.error('[Report] Excel Error:', e);
    if (!res.headersSent) res.status(500).json({ error: e.message }); 
  }
});

// PDF Export
app.get('/api/reports/pdf', verifyToken, async (req, res) => {
  try {
    const where = req.userRole === 'student' ? { student_id: req.userId } : {};
    const records = await Attendance.findAll({
      where,
      include: [{ model: Student, attributes: ['name','register_number'] }, { model: Subject, attributes: ['subject_name'] }],
      order: [['date','DESC']], limit: 200
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=attendance_report.pdf');

    const doc = new PDFDocument({ margin: 40, size: 'A4', bufferPages: true });
    doc.pipe(res);

    const drawHeader = (headerDoc) => {
      headerDoc.rect(0, 0, headerDoc.page.width, 80).fill('#0f766e');
      headerDoc.fillColor('white').fontSize(22).font('Helvetica-Bold').text('LearnTrack', 40, 20);
      headerDoc.fontSize(11).font('Helvetica').text('Automated Attendance Report', 40, 48);
      headerDoc.fontSize(9).text(`Generated: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}`, 40, 64);
      headerDoc.fillColor('#111827').moveDown(3);
    };

    drawHeader(doc);

    // Summary
    const total = records.length;
    const present = records.filter(r => r.status === 'Present').length;
    const absent = total - present;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;

    doc.rect(40, 95, doc.page.width - 80, 60).fill('#f0fdf4').stroke('#d1fae5');
    doc.fillColor('#065f46').font('Helvetica-Bold').fontSize(10)
      .text(`Total Records: ${total}`, 60, 110)
      .text(`Present: ${present}`, 60, 125)
      .text(`Absent: ${absent}`, 200, 110)
      .text(`Overall Attendance: ${pct}%`, 200, 125);

    doc.fillColor('#111827').moveDown(2);
    doc.y = 170;

    // Table helper
    const drawTableHead = (d, y) => {
      const cols = [40, 135, 280, 380, 460, 520];
      const headers = ['Reg. No', 'Student Name', 'Subject', 'Date', 'Hr', 'Status'];
      d.rect(40, y, d.page.width - 80, 22).fill('#0f766e');
      d.fillColor('white').font('Helvetica-Bold').fontSize(9);
      headers.forEach((h, i) => d.text(h, cols[i], y + 6, { width: 90, lineBreak: false }));
      return y + 25;
    };

    let currentY = drawTableHead(doc, doc.y);
    const cols = [40, 135, 280, 380, 460, 520];

    // Table rows
    records.forEach((r, idx) => {
      if (currentY > 750) {
        doc.addPage();
        drawHeader(doc);
        currentY = drawTableHead(doc, 100);
      }

      if (idx % 2 === 0) doc.rect(40, currentY, doc.page.width - 80, 18).fill('#f8fafc');
      doc.fillColor('#374151').font('Helvetica').fontSize(8);
      
      const vals = [
        r.Student?.register_number || '--', 
        r.Student?.name || 'Unknown', 
        r.Subject?.subject_name || '--', 
        r.date, 
        r.hour, 
        r.status
      ];

      vals.forEach((v, i) => {
        doc.text(String(v), cols[i], currentY + 4, { width: 90, lineBreak: false });
      });

      const sc = r.status === 'Present' ? '#065f46' : '#991b1b';
      doc.fillColor(sc).font('Helvetica-Bold').text(r.status, cols[5], currentY + 4, { width: 60, lineBreak: false });
      
      currentY += 20;
    });

    doc.end();
  } catch (e) { 
    console.error('[Report] PDF Error:', e);
    if (!res.headersSent) res.status(500).json({ error: e.message }); 
  }
});

// ═══════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════
sequelize.sync().then(async () => {
  // Sync Departments
  const [cs] = await Department.findOrCreate({ where: { department_name: 'Computer Science' } });

  // Auto-seed Admin
  const adminExists = await Admin.count();
  if (adminExists === 0) {
    await Admin.create({ name: 'Super Admin', email: 'admin@college.local', password: bcrypt.hashSync('admin123', 8) });
    console.log('  🎁  Admin seeded: admin@college.local');
  }

  // Auto-seed Faculty
  const facultyExists = await Faculty.count();
  if (facultyExists === 0) {
    await Faculty.create({ name: 'Dr. Smith', email: 'faculty@college.local', mobile_number: '9876543210', password: bcrypt.hashSync('admin123', 8), department_id: cs.department_id });
    console.log('  🎁  Faculty seeded: faculty@college.local');
  }

  // Auto-seed Student
  const studentExists = await Student.count();
  if (studentExists === 0) {
    await Student.create({ name: 'Madhan Mohan', register_number: 'CS2021011', email: 'madhanmohan01107@gmail.com', mobile_number: '9000000010', year: 2, section: 'A', password: bcrypt.hashSync('admin123', 8), department_id: cs.department_id });
    console.log('  🎁  Student seeded: madhanmohan01107@gmail.com');
  }
  
  app.listen(PORT, () => {
    console.log('\n  ✅  LearnTrack server running!');
    console.log(`  🌐  Portal URL: http://localhost:${PORT}/login.html\n`);
  });
}).catch(err => console.error('DB sync error:', err));
