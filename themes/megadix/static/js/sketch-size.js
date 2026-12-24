// Canvas size for a sketch: pass [width, height], plus an optional size for narrow screens.
// The choice is made once, when the page loads.
function sketchSize(size, narrow) {
  const stage = document.getElementById('stage');
  return narrow && stage && stage.clientWidth < 600 ? narrow : size;
}
