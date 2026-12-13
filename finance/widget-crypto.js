/* AES-256-GCM decryption in plain JavaScript, for the iPhone home screen widget (the free Scriptable app has no
   WebCrypto). Finance encrypts with the browser's own WebCrypto; this only reads it back, and checks the tag, so a
   changed or wrong file is refused instead of shown. The same factory text is copied into the widget script, so the
   code tested here is the code that runs on the phone. No network, no storage. */
(function(root,factory){const api=factory();api.source='('+factory.toString()+')()';if(typeof module==='object'&&module.exports)module.exports=api;else root.WidgetCrypto=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const SBOX=new Uint8Array(256);
 (function(){let p=1,q=1;do{p=p^((p<<1)&0xff)^(p&0x80?0x1b:0);q^=q<<1;q^=q<<2;q^=q<<4;q&=0xff;if(q&0x80)q^=0x09;
   const x=q^((q<<1|q>>7)&0xff)^((q<<2|q>>6)&0xff)^((q<<3|q>>5)&0xff)^((q<<4|q>>4)&0xff);SBOX[p]=(x^0x63)&0xff;}while(p!==1);SBOX[0]=0x63;})();
 const xt=b=>((b<<1)^(b&0x80?0x1b:0))&0xff;
 function expand(key){
  if(key.length!==32)throw new Error('The widget key must be 32 bytes.');
  const w=new Uint8Array(240);w.set(key);let rcon=1;
  for(let i=32;i<240;i+=4){let t=[w[i-4],w[i-3],w[i-2],w[i-1]];
   if(i%32===0){t=[SBOX[t[1]]^rcon,SBOX[t[2]],SBOX[t[3]],SBOX[t[0]]];rcon=xt(rcon);}
   else if(i%32===16)t=t.map(b=>SBOX[b]);
   for(let j=0;j<4;j++)w[i+j]=w[i-32+j]^t[j];}
  return w;
 }
 function encryptBlock(w,input){
  const s=Uint8Array.from(input);
  const add=r=>{for(let i=0;i<16;i++)s[i]^=w[r*16+i];};
  add(0);
  for(let r=1;r<=14;r++){
   for(let i=0;i<16;i++)s[i]=SBOX[s[i]];
   const t=Uint8Array.from(s);for(let c=0;c<4;c++)for(let row=1;row<4;row++)s[c*4+row]=t[((c+row)%4)*4+row];
   if(r<14)for(let c=0;c<4;c++){const a=s.slice(c*4,c*4+4),x=a[0]^a[1]^a[2]^a[3];for(let k=0;k<4;k++)s[c*4+k]=a[k]^x^xt(a[k]^a[(k+1)%4]);}
   add(r);
  }
  return s;
 }
 /* GF(2^128) multiply, bit by bit (GCM's bit order). Small payloads only, so speed does not matter. */
 function gmul(x,y){
  const z=new Uint8Array(16),v=Uint8Array.from(y);
  for(let i=0;i<128;i++){
   if(x[i>>3]&(0x80>>(i&7)))for(let k=0;k<16;k++)z[k]^=v[k];
   const lsb=v[15]&1;for(let k=15;k>0;k--)v[k]=(v[k]>>1)|((v[k-1]&1)<<7);v[0]>>=1;if(lsb)v[0]^=0xe1;
  }
  return z;
 }
 function ghash(h,aad,ct){
  let y=new Uint8Array(16);
  const feed=buf=>{for(let i=0;i<buf.length;i+=16){const blk=new Uint8Array(16);blk.set(buf.subarray(i,Math.min(i+16,buf.length)));for(let k=0;k<16;k++)y[k]^=blk[k];y=gmul(y,h);}};
  feed(aad);feed(ct);
  const len=new Uint8Array(16),bits=(n,o)=>{let v=n*8;for(let k=7;k>=0;k--){len[o+k]=v%256;v=Math.floor(v/256);}};bits(aad.length,0);bits(ct.length,8);
  for(let k=0;k<16;k++)y[k]^=len[k];return gmul(y,h);
 }
 const inc=c=>{for(let k=15;k>=12;k--){c[k]=(c[k]+1)&0xff;if(c[k])break;}};
 /* data = ciphertext followed by the 16-byte tag (what WebCrypto's AES-GCM encrypt returns). 12-byte iv. */
 function gcmDecrypt(key,iv,data,aad){
  if(iv.length!==12)throw new Error('The widget file has a bad iv.');
  if(data.length<16)throw new Error('The widget file is too short.');
  aad=aad||new Uint8Array(0);
  const w=expand(key),h=encryptBlock(w,new Uint8Array(16)),ct=data.subarray(0,data.length-16),tag=data.subarray(data.length-16);
  const j0=new Uint8Array(16);j0.set(iv);j0[15]=1;
  const s=encryptBlock(w,j0),g=ghash(h,aad,ct);let bad=0;for(let k=0;k<16;k++)bad|=(g[k]^s[k])^tag[k];
  if(bad)throw new Error('The widget file could not be read with this key.');
  const out=new Uint8Array(ct.length),c=Uint8Array.from(j0);
  for(let i=0;i<ct.length;i+=16){inc(c);const ks=encryptBlock(w,c);for(let k=0;k<16&&i+k<ct.length;k++)out[i+k]=ct[i+k]^ks[k];}
  return out;
 }
 const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
 function fromB64(s){s=String(s).replace(/[^A-Za-z0-9+/]/g,'');const out=[];let buf=0,bits=0;for(const ch of s){buf=(buf<<6)|B64.indexOf(ch);bits+=6;if(bits>=8){bits-=8;out.push((buf>>bits)&0xff);}}return new Uint8Array(out);}
 function utf8(bytes){let s='';for(let i=0;i<bytes.length;i++)s+='%'+bytes[i].toString(16).padStart(2,'0');return decodeURIComponent(s);}
 /* The widget file: {v:1, iv, ct} in base64. Returns the parsed note. */
 function open(file,keyB64){const f=typeof file==='string'?JSON.parse(file):file;if(!f||f.v!==1)throw new Error('Unknown widget file.');return JSON.parse(utf8(gcmDecrypt(fromB64(keyB64),fromB64(f.iv),fromB64(f.ct))));}
 return {gcmDecrypt,fromB64,utf8,open,encryptBlock,expand};
});
