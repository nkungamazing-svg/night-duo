'use strict';

const button = document.getElementById('open');

button.addEventListener('click', () => {
  if (window.launcher) window.launcher.open();
});
