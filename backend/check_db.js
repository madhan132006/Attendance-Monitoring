const { Student, Faculty, Admin } = require('./models');
const { Sequelize } = require('sequelize');

async function check() {
  try {
    const students = await Student.findAll();
    const faculty = await Faculty.findAll();
    const admins = await Admin.findAll();
    console.log('Students:', students.map(s => s.email));
    console.log('Faculty:', faculty.map(f => f.email));
    console.log('Admins:', admins.map(a => a.email));
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}
check();
