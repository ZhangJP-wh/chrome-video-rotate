'use strict';
// The top document owns visibility, so reloads reset it even after worker suspension.
chrome.action.onClicked.addListener(async tab=>{
  if(tab.id==null) return;
  try {
    const visible=await chrome.tabs.sendMessage(tab.id,{type:'toggle'},{frameId:0});
    if(typeof visible==='boolean') await chrome.tabs.sendMessage(tab.id,{type:'sync',visible});
  } catch {
    // Restricted pages and closed tabs have no content script.
  }
});

// A player iframe can load after the user has already opened the tools.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message.type!=='initial' || sender.tab?.id==null) return;
  chrome.tabs.sendMessage(sender.tab.id,{type:'query'},{frameId:0})
    .then(reply,()=>reply(false));
  return true;
});
