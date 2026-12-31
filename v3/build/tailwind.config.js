// Сборка стилей: из папки v3 запустить
//   npx tailwindcss@3 -c build/tailwind.config.js -i css/theme.css -o css/app.css --minify
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: { extend: {} },
  plugins: [],
};
