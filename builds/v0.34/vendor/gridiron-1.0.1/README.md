# Gridiron
A shared design system for desktop utility apps: plain CSS and JavaScript, dark, light and high-contrast themes, three densities, sharp corners.

## Charts
Load charts.js after components.css. `DSChart.create(hostElement, {type, title, desc, x, series:[{id,name,values}], format})` where type is line, area, bar, hbar, donut (series carry `value`), heat (rows, cols, values, scale 'seq' or 'div') or spark. Color slot follows the series' position in the full list, so hiding a series never repaints the rest. Call `chart.update({...})` with new data and `chart.setLoading(true)` while reloading.


## Panels
Load panels.js after components.css and call `DSPanel.init()` once. Open modal dialogs with `DSPanel.open(dialog, {opener, modal, initial})`; it allows two modal layers, returns false for a third, returns focus to the opener on close and keeps toasts above. Set `dialog.__guard = function(source){ return true }` to block Escape or backdrop close (unsaved changes, running task). Bind a popover with `DSPanel.popover(button, panel, {align})` and a floating panel with `DSPanel.float(panel, gripButton)`.
