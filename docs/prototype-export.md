# Getting data out of the prototype

The prototype keeps its data in the Claude artifact's own browser storage (and its cloud copy). Shift Buddy runs on GitHub Pages, a different origin, so it cannot read that storage. Paste these two pieces into the prototype once, open it, and tap the new button. It saves one JSON file that Shift Buddy imports from Settings (gear icon) → Import.

## 1. Button

Find this line in the prototype:

```html
<div class="card cl"><span id="cloud"></span><button id="exall">Export all (CSV)</button></div>
```

Replace it with:

```html
<div class="card cl"><span id="cloud"></span><button id="exall">Export all (CSV)</button><button id="exjson">Export for Shift Buddy (JSON)</button></div>
```

## 2. Script

Paste this just above the line `initCloud();` at the very end of the script:

```js
$("exjson").onclick=function(){
if(!DL){toast("Saving files is not available here");return}
var d=new Date();
DL.save({filename:"prototype-export-"+d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")+".json",data:JSON.stringify({format:"flaker-tracker-export",exportedAt:d.toISOString(),live:localStorage.getItem(KEY),shifts:localStorage.getItem(KEY2)})}).then(function(){toast("File saved")}).catch(function(e){if(!e||e.code!=="declined")toast("Could not save the file")});
};
```

The file holds the live shift and every saved shift, including any that synced down from the prototype's cloud copy. Importing it twice adds nothing the second time.
