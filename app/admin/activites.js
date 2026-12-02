/* Ordre des étapes à la main (glisser-déposer), types d'intervention, photos de preuve et bilan mensuel. */

/* ---------- glisser-déposer des étapes (souris et doigt) ----------
   On attrape la poignée ⠿ d'une étape ; la ligne suit le pointeur et les autres se décalent.
   Au lâcher, l'ordre devient « choisi à la main » et l'itinéraire est retracé. */
(()=>{let g=null;
 const lignes=ol=>[...ol.querySelectorAll("li[data-etape]")];
 document.addEventListener("pointerdown",e=>{const h=e.target.closest(".poignee");if(!h||!S.td||e.button>0)return;
  const li=h.closest("li[data-etape]"),ol=li&&li.closest("ol[data-glisse]");if(!ol)return;e.preventDefault();
  const r=li.getBoundingClientRect();g={li,ol,y0:e.clientY,dy:0,h:r.height,avant:lignes(ol).map(x=>x.dataset.etape)};
  li.classList.add("glisse");document.body.classList.add("glisse-en-cours");try{h.setPointerCapture(e.pointerId)}catch(_){}});
 document.addEventListener("pointermove",e=>{if(!g)return;e.preventDefault();
  const {li,ol}=g;li.style.transform=`translateY(${e.clientY-g.y0}px)`;
  // Échange avec la voisine dès que le pointeur dépasse son milieu.
  const ls=lignes(ol),i=ls.indexOf(li);
  const prev=ls[i-1],next=ls[i+1];
  if(next){const r=next.getBoundingClientRect();if(e.clientY>r.top+r.height/2){next.after(li);g.y0+=r.height;li.style.transform=`translateY(${e.clientY-g.y0}px)`;return}}
  if(prev){const r=prev.getBoundingClientRect();if(e.clientY<r.top+r.height/2){prev.before(li);g.y0-=r.height;li.style.transform=`translateY(${e.clientY-g.y0}px)`}}
  // Fait défiler la page près des bords (écran de téléphone).
  if(e.clientY<60)scrollBy(0,-12);else if(e.clientY>innerHeight-60)scrollBy(0,12)},{passive:false});
 const fin=()=>{if(!g)return;const {li,ol,avant}=g;g=null;li.classList.remove("glisse");li.style.transform="";document.body.classList.remove("glisse-en-cours");
  const apres=lignes(ol).map(x=>x.dataset.etape);if(apres.join()===avant.join()||!S.td)return;
  const d=S.td;d.ord=apres;d.manuel=true;recalculer();const y=scrollY;render();scrollTo({top:y})};
 document.addEventListener("pointerup",fin);document.addEventListener("pointercancel",fin);
})();
