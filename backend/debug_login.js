const { Admin, Faculty, Student } = require('./models');
const bcrypt = require('bcryptjs');

async function debugLogin() {
  const email = 'admin@college.local';
  const role = 'admin';
  const password = 'admin123';
  
  const user = await Admin.findOne({ where: { email } });
  if (!user) { console.log('DEBUG: User not found in Admin table'); return; }
  
  const ok = bcrypt.compareSync(password, user.password);
  console.log('DEBUG: User found! Password matches:', ok);
  console.log('DEBUG: DB Password hash:', user.password);
}
debugLogin();
