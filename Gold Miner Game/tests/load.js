const fs = require('fs'), path = require('path');
const src = ['core.js', 'profile.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
module.exports = new Function(src.replace("if (typeof module !== 'undefined') module.exports = GM;", '') + '\nreturn GM;')();
