/* Orb, ticket slab and Echo Seal disc. The disc mirrors the live ticket
   seal state below and runs the same Echo Seal proof on tap. */
(function(root){
"use strict";
function sealState(hasCard,broken){return !hasCard?"ready":broken?"broken":"sealed"}
var LABELS={ready:"Tap to run",sealed:"Sealed",broken:"Broken"};
var api={sealState:sealState,LABELS:LABELS};
root.EchoSeal3D=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(typeof document==="undefined")return;

  function lowPower(){try{return matchMedia("(prefers-reduced-motion: reduce)").matches||(navigator.connection&&navigator.connection.saveData)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||(navigator.deviceMemory&&navigator.deviceMemory<=2)}catch(e){return false}}
  function armStage(stage,scene){
    if(!stage)return false;
    if(lowPower()){stage.classList.add("p3-static");return false}
    if("IntersectionObserver" in window)new IntersectionObserver(function(es){es.forEach(function(e){stage.classList.toggle("p3-paused",!e.isIntersecting)})},{threshold:.25}).observe(stage);
    document.addEventListener("visibilitychange",function(){stage.classList.toggle("p3-paused",document.hidden)});
    if(scene&&matchMedia("(pointer: fine)").matches){
      var raf=0;
      stage.addEventListener("pointermove",function(e){if(raf)return;raf=requestAnimationFrame(function(){raf=0;var r=stage.getBoundingClientRect();var x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;scene.style.setProperty("--p3ry",(x*7).toFixed(2)+"deg");scene.style.setProperty("--p3rx",(-y*5).toFixed(2)+"deg")})});
      stage.addEventListener("pointerleave",function(){scene.style.setProperty("--p3ry","0deg");scene.style.setProperty("--p3rx","0deg")});
    }
    return true;
  }

var stage=document.getElementById("p3Stage"),scene=document.getElementById("p3Scene");
armStage(stage,scene);
var label=document.getElementById("p3SealState"),disc=document.getElementById("p3Seal");
function sync(){
  var card=document.querySelector(".seal-card");
  var s=sealState(!!card,!!(card&&card.classList.contains("broken")));
  if(stage.dataset.seal!==s)stage.dataset.seal=s;if(label.textContent!==LABELS[s])label.textContent=LABELS[s];
}
sync();
if("MutationObserver" in window)new MutationObserver(sync).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
disc.addEventListener("click",function(){
  var btn=document.getElementById("echoseal-demo");if(btn)btn.click();
});
})(typeof window!=="undefined"?window:globalThis);
