const {app,BrowserWindow,shell}=require('electron')
const url='http://127.0.0.1:'+Number(process.env.PORT||3968)+'/'
app.whenReady().then(()=>{
 const win=new BrowserWindow({title:'Agent Assets Forge',width:1490,height:960,minWidth:1050,minHeight:725,backgroundColor:'#f9f9f6',autoHideMenuBar:true,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true}})
 win.webContents.setWindowOpenHandler(({url:target})=>{
  if(target===url+'game/?live=1')return {action:'allow',overrideBrowserWindowOptions:{webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}}}
  if(/^https:\/\/huaban\.com\/pins\/\d+$/.test(target))shell.openExternal(target)
  return {action:'deny'}
 })
 win.webContents.on('will-navigate',(e,target)=>{if(!target.startsWith(url))e.preventDefault()})
 win.loadURL(url)
})
app.on('window-all-closed',()=>app.quit())
