const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

const sequelize = new Sequelize({ dialect: 'sqlite', storage: path.join(__dirname, 'database.sqlite'), logging: false });

// ── ADMIN ──────────────────────────────────────
const Admin = sequelize.define('Admin', {
  admin_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name:     { type: DataTypes.STRING, allowNull: false },
  email:    { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false }
});

// ── DEPARTMENT ──────────────────────────────────────
const Department = sequelize.define('Department', {
  department_id:   { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  department_name: { type: DataTypes.STRING, allowNull: false, unique: true }
});

// ── FACULTY ──────────────────────────────────────
const Faculty = sequelize.define('Faculty', {
  faculty_id:    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name:          { type: DataTypes.STRING, allowNull: false },
  email:         { type: DataTypes.STRING, allowNull: false, unique: true },
  mobile_number: { type: DataTypes.STRING },
  password:      { type: DataTypes.STRING, allowNull: false }
});

// ── STUDENT ──────────────────────────────────────
const Student = sequelize.define('Student', {
  student_id:       { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  register_number:  { type: DataTypes.STRING, unique: true },
  name:             { type: DataTypes.STRING, allowNull: false },
  email:            { type: DataTypes.STRING, allowNull: false, unique: true },
  mobile_number:    { type: DataTypes.STRING },
  year:             { type: DataTypes.INTEGER, defaultValue: 1 },
  section:          { type: DataTypes.STRING, defaultValue: 'A' },
  password:         { type: DataTypes.STRING, allowNull: false }
});

// ── SUBJECT ──────────────────────────────────────
const Subject = sequelize.define('Subject', {
  subject_id:   { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  subject_name: { type: DataTypes.STRING, allowNull: false },
  subject_code: { type: DataTypes.STRING }
});

// ── TIMETABLE ──────────────────────────────────────
const Timetable = sequelize.define('Timetable', {
  timetable_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  year:         { type: DataTypes.INTEGER, allowNull: false },
  section:      { type: DataTypes.STRING, allowNull: false },
  day:          { type: DataTypes.STRING, allowNull: false },
  hour:         { type: DataTypes.INTEGER, allowNull: false },
  start_time:   { type: DataTypes.STRING },
  end_time:     { type: DataTypes.STRING }
});

// ── ATTENDANCE ──────────────────────────────────────
const Attendance = sequelize.define('Attendance', {
  attendance_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  date:          { type: DataTypes.DATEONLY, allowNull: false },
  hour:          { type: DataTypes.INTEGER, defaultValue: 1 },
  status:        { type: DataTypes.ENUM('Present', 'Absent', 'Late'), allowNull: false }
});

// ── NOTIFICATION ──────────────────────────────────────
const Notification = sequelize.define('Notification', {
  notification_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  message:         { type: DataTypes.TEXT, allowNull: false },
  type:            { type: DataTypes.STRING, defaultValue: 'warning' }, // warning | info | success
  is_read:         { type: DataTypes.BOOLEAN, defaultValue: false },
  created_at:      { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

// ── ASSOCIATIONS ──────────────────────────────────────
// Department → Faculty, Student, Subject, Timetable
Department.hasMany(Faculty, { foreignKey: 'department_id' });
Faculty.belongsTo(Department, { foreignKey: 'department_id' });

Department.hasMany(Student, { foreignKey: 'department_id' });
Student.belongsTo(Department, { foreignKey: 'department_id' });

Department.hasMany(Subject, { foreignKey: 'department_id' });
Subject.belongsTo(Department, { foreignKey: 'department_id' });

Department.hasMany(Timetable, { foreignKey: 'department_id' });
Timetable.belongsTo(Department, { foreignKey: 'department_id' });

// Faculty → Subject, Timetable, Attendance
Faculty.hasMany(Subject, { foreignKey: 'faculty_id' });
Subject.belongsTo(Faculty, { foreignKey: 'faculty_id', as: 'assignedFaculty' });

Faculty.hasMany(Timetable, { foreignKey: 'faculty_id' });
Timetable.belongsTo(Faculty, { foreignKey: 'faculty_id' });

Faculty.hasMany(Attendance, { foreignKey: 'faculty_id' });
Attendance.belongsTo(Faculty, { foreignKey: 'faculty_id' });

// Subject → Timetable, Attendance
Subject.hasMany(Timetable, { foreignKey: 'subject_id' });
Timetable.belongsTo(Subject, { foreignKey: 'subject_id' });

Subject.hasMany(Attendance, { foreignKey: 'subject_id' });
Attendance.belongsTo(Subject, { foreignKey: 'subject_id' });

// Student → Attendance, Notification
Student.hasMany(Attendance, { foreignKey: 'student_id' });
Attendance.belongsTo(Student, { foreignKey: 'student_id' });

Student.hasMany(Notification, { foreignKey: 'student_id' });
Notification.belongsTo(Student, { foreignKey: 'student_id' });

module.exports = { sequelize, Admin, Department, Faculty, Student, Subject, Timetable, Attendance, Notification };
