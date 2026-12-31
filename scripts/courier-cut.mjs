// 1:1 source-space ownership paths. Earlier paths claim pixels first.
// No resampling, alpha multiplication, automatic color transform, or re-drawing.
import sharp from 'sharp'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import figure from '../packages/figure.json' with {type:'json'}
const dir='assets/courier-form',src='assets/courier-approved.png'
fs.mkdirSync(dir+'/parts',{recursive:true})
const N=1254,A=3072
const raw={width:N,height:N,channels:4}
const {data,info}=await sharp(src).ensureAlpha().raw().toBuffer({resolveWithObject:true})
if(info.width!==N||info.height!==N)throw Error('Expected approved 1254 x 1254 V1')
const path={
 hat:'M0 0 H952 V153 L830 238 Q811 227 771 226 Q726 283 669 231 Q670 215 644 219 C507 248 373 372 293 371 L201 351 0 350Z',
 braid:'M832 608 Q851 614 866 600 Q881 586 893 590 L900 552 925 537 938 525 988 528 1001 604 952 629 954 665 911 713 867 710 867 694 840 688 807 659 800 659 807 640 818 621Z',
 head:'M0 0 H984 V522 L929 527 911 547 904 555 904 596 866 617 816 611 C800 634 779 644 753 652 Q694 678 627 663 Q557 623 507 623 Q517 652 545 662 Q486 669 444 633 L460 655 Q439 648 426 631 L399 636 389 633 372 624 359 618 365 647 Q348 642 331 627 L284 629 232 598 140 558 0 531Z',
 collar:'M306 622 Q360 630 410 592 L750 603 787 664 793 676 Q829 677 834 697 Q810 695 790 722 Q750 766 716 739 L686 724 645 725 573 759 539 762 C487 760 424 680 366 689 Q324 686 280 730 Q270 696 314 674Z',
 armL:'M302 689 L351 676 423 692 453 717 Q465 754 434 770 L441 808 Q498 810 500 845 Q501 891 456 901 Q428 906 394 859 L368 847 363 827 Q352 829 326 821 L325 805 Q300 803 298 775Z',
 armR:'M800 679 L874 706 886 702 910 696 935 697 960 706 962 733 Q996 735 995 764 Q992 805 937 811 L926 811 Q913 787 891 795 L872 806 855 821 838 814 Q786 879 722 817 L728 794 Q748 761 737 739Z',
 sword:'M935 700 L970 665 950 627 1001 614 1254 440 1254 838 993 823 934 863 833 887 846 831 868 792Z',
 bag:'M276 773 L318 772 390 797 C476 732 560 740 569 794 L567 828 539 846 518 858 497 871 C450 949 452 1003 365 998 Q322 990 282 979 L249 966 197 950 195 926 C194 873 219 836 273 793Z',
 body:'M366 651 L640 633 795 674 739 793 721 818 713 858 864 944 816 999 757 1000 740 982 Q715 1000 688 984 Q646 968 588 1014 Q586 1027 595 1031 Q551 1063 482 1032 Q439 968 396 997 L351 917 464 832 399 770 315 729Z',
 bootL:'M0 945 L248 947 292 980 353 1002 C311 1000 307 1084 350 1080 L342 1125 263 1182 0 1200Z',
 bootR:'M629 1132 Q654 1090 721 1069 Q779 1045 828 1063 L987 1123 988 1254 616 1254Z',
 legL:'M0 913 L492 880 553 1014 507 1095 359 1152 0 1254Z',
 legR:'M457 1014 L609 868 783 945 842 1101 585 1254 418 1254Z',
 cape:'M0 0H1254V1254H0Z'
}
// Attachment pivots and bone parents in the original image's coordinate system.
const joints=Object.fromEntries(Object.entries(figure.idle[0]).map(([n,[[x,y],,parent]])=>[n,[x,y,parent]]))
Object.assign(joints,{cape:[344,687,'body'],bag:[435,805,'body'],sword:[927,761,'handR'],collar:[599,700,'body'],braid:[866,604,'head'],hat:[662,212,'head'],skirt:[577,837,'pelvis'],strap:[687,720,'body']})
const mask=async d=>sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+N+'" height="'+N+'"><path d="'+d+'" fill="white"/></svg>')).extractChannel(3).raw().toBuffer()
const names=Object.keys(path),owner=new Uint8Array(N*N).fill(255)
for(const [k,d] of Object.entries(path)){
 const m=await mask(d)
 for(let i=0;i<m.length;i++)if(owner[i]===255&&m[i]>=128&&data.readUInt32LE(i*4))owner[i]=names.indexOf(k)
}
// A few tiny islands at the end of a curve can otherwise drift on a different
// bone. Keep substantial connected regions (the sword has two), then give
// stray pixels, including invisible RGB, to the nearest region.
const visited=new Uint8Array(N*N),queue=new Uint32Array(N*N)
const near=[1,-1,N,-N]
let total=0
for(let p=0;p<owner.length;p++){
 if(visited[p]||data[p*4+3]<12)continue
 visited[p]=1
 const base=total
 queue[total++]=p
 for(let k=base;k<total;k++)for(const off of near){
  const j=queue[k]+off
  if(Math.abs(j%N-queue[k]%N)<=1&&!visited[j]&&owner[j]===owner[p]&&data[j*4+3]>=12){
   visited[j]=1;queue[total++]=j
  }
 }
 if(total-base<1200)total=base
}
const closest=new Uint8Array(N*N).fill(255)
for(let k=0;k<total;k++)closest[queue[k]]=owner[queue[k]]
for(let i=0;i<total;i++)for(const off of near){
 const j=queue[i]+off
 if(Math.abs(j%N-queue[i]%N)<=1&&closest[j]===255){closest[j]=closest[queue[i]];queue[total++]=j}
}
for(let i=0;i<owner.length;i++)if(owner[i]!==255)owner[i]=closest[i]
async function split(parent,name,shape){
 const index=names.indexOf(parent),next=names.length,m=await mask(shape)
 names.push(name)
 for(let i=0;i<owner.length;i++)if(owner[i]===index&&m[i]>=128)owner[i]=next
}
await split('armR','foreR','M838 806 C821 774 843 718 892 708 L1080 632 1088 947 809 935Z')
await split('armL','foreL','M323 821 Q351 741 384 748 Q426 755 438 780 L527 816 502 931 291 872Z')
await split('body','strap','M692 705 Q627 798 444 881 L474 912 551 889 Q598 878 613 862 L649 838 647 822 Q713 769 729 717Z')
await split('body','skirt','M331 879 L564 824 710 833 861 916 860 1101 380 1101Z')
const baseOrder=['cape','legR','bootR','legL','bootL','body','skirt','strap','bag','sword','armR','foreR','armL','foreL','collar','head','hat','braid']
// Joint liners sample the local fabric across each cut. Only the moving pose
// exposes them. They have their own slots and never enter the bind pose.
const linings={
 // Each entry is the closed contour of an occluded joint and an adjacent
 // swatch coordinate. Underlap the edge rather than clipping to the gap.
 cape:[['M119 803 Q143 656 283 635 Q382 599 443 701 L459 830 Q276 919 192 892 Q133 865 119 803Z',156,833,9]],
 collar:[['M301 693 Q350 570 580 604 Q739 602 772 674 Q777 703 739 731 L533 722 Q413 656 301 693Z',450,671,7]],
 bootL:[['M265 1009 Q283 963 341 998 C302 1006 302 1085 343 1083 Q326 1120 260 1091Z',286,1069,8]],
 bootR:[['M664 1108 Q727 1045 790 1063 L787 1102 692 1143Z',758,1091,6]],
 foreR:[['M876 757 Q918 696 958 727 Q999 759 949 793 Q910 808 876 757Z',926,747,5]],
 foreL:[['M335 799 Q347 743 401 766 L437 842 399 844Z',390,794,6]],
 bag:[['M253 877 Q256 795 449 767 Q584 748 540 844 Q470 885 424 961 Q362 970 253 877Z',498,805,8]],
 sword:[['M858 825 L985 690 1016 720 891 851Z',913,793,8]]
}
const parts={}
function part(name,buf){
 let l=N,t=N,r=0,b=0
 for(let i=0;i<N*N;i++)if(buf.readUInt32LE(i*4)){let x=i%N,y=i/N|0;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 if(r<l)throw Error(name+' is empty')
 const w=r-l+1,h=b-t+1,bytes=Buffer.alloc(w*h*4)
 for(let y=0;y<h;y++)buf.copy(bytes,y*w*4,((t+y)*N+l)*4,((t+y)*N+l+w)*4)
 parts[name]={name,l,t,w,h,bytes}
}
for(const [i,name] of names.entries()){
 const buf=Buffer.alloc(data.length)
 for(let j=0;j<N*N;j++)if(owner[j]===i)buf.writeUInt32LE(data.readUInt32LE(j*4),j*4)
 part(name,buf)
 if(!linings[name])continue
 buf.fill(0)
 const shapes=linings[name].map(([d,sx,sy,weight])=>{
   const p=4*(sy*N+sx)
   if(data[p+3]<170)throw Error('Choose solid sample '+name+' '+sx)
   return '<path d="'+d+'" fill="#'+data.toString('hex',p,p+3)+'" stroke="#2d172d" stroke-width="'+weight+'" stroke-linejoin="round"/>'
 }).join('')
 const joint=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+N+'" height="'+N+'">'+shapes+'</svg>')).raw().toBuffer()
 part(name+'_join',joint)
}
const under=await sharp('assets/courier-form/source/under-v1.png').raw().toBuffer()
for(const [k,d] of Object.entries({
 head:'M255 92 H845 V298 L685 278 452 335 226 444Z',
 body:'M513 679 L567 679 567 652 690 670 691 682 733 687 770 745 738 792 701 814 701 860 528 860 492 808 503 757Z',
 skirt:'M295 911 L511 826 701 831 746 872 820 964 715 988 678 977 554 1035 496 1021 394 957 323 976Z',
 armL:'M270 658 H553 Q594 714 536 777 L427 798 393 759 313 833 263 781Z',
 armR:'M710 702 L848 703 Q899 726 867 783 Q856 841 783 855 L713 835 705 807 Q744 753 710 702Z'
})){
 const m=await mask(d),buf=Buffer.alloc(data.length)
 for(let i=0;i<m.length;i++)if(m[i]>127)buf.writeUInt32LE(under.readUInt32LE(i*4),i*4)
 if(k==='armR'){
  // Close the sleeve behind the glove for the bent elbow on the fall.
  const center=await mask('M797 733 C836 681 892 718 862 777 Q854 808 812 815 L780 801Z')
  for(let i=0;i<m.length;i++)if(center[i]>127&&buf[i*4+3]<64)buf.writeUInt32LE(under.readUInt32LE((773*N+799)*4),i*4)
 }
 part(k+'_join',buf)
}
// Dedicated geometry textures for the skinned pelvis and projected legs.
// X axis runs from proximal to distal. Bone projections control the length.
for(const [name,d] of Object.entries({
 hipVolume:'M447 886 Q462 835 560 834 Q666 835 683 897 C715 1011 416 1021 447 886Z',
 thigh:'M68 6 Q151 3 218 12 C297 16 297 131 218 134 Q143 144 68 140 C-14 140 -14 6 68 6Z',
 calf:'M68 14 Q137 9 218 19 C288 23 288 123 218 127 Q141 138 68 132 C-6 132 -6 14 68 14Z'
})){
 const fill=name==='hipVolume'?'#382535':'url(#cloth)'
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1254" height="1254"><defs><linearGradient id="cloth" x2=".25" y2="1"><stop stop-color="#41283c"/><stop offset=".49" stop-color="#493044"/><stop offset=".5" stop-color="#594052"/><stop offset="1" stop-color="#57404f"/></linearGradient></defs><path d="'+d+'" fill="'+fill+'" stroke="#2c1428" stroke-width="8"/></svg>'
 if(name!=='hipVolume'){
  part(name+'Edge',await sharp(Buffer.from(svg.replace('fill="url(#cloth)"','fill="#2c1428"'))).raw().toBuffer())
  part(name,await sharp(Buffer.from(svg.replace('stroke-width="8"','stroke="none"').replace('stroke="#2c1428" ',''))).raw().toBuffer())
 }else part(name,await sharp(Buffer.from(svg)).raw().toBuffer())
}
const closed=await sharp('assets/courier-form/source/closed-v1.png').raw().toBuffer()
if(closed.length!==data.length)throw Error('Expression must be registered at 1:1')
for(const [k,path] of Object.entries({
 blink:'M482 368 H848 V567 L758 558 693 564 666 602 484 614Z',
 hurt:'M482 368 H848 V579 L767 648 689 655 484 614Z'
})){
 const alpha=await mask(path),pixels=Buffer.alloc(data.length)
 for(let j=0;j<alpha.length;j++)if(owner[j]===names.indexOf('head'))pixels.writeUInt32LE((alpha[j]>126?closed:data).readUInt32LE(j*4),j*4)
 part(k,pixels)
}
const rects={},origin={},atlas=Buffer.alloc(A*A*4)
const sky=new Int32Array(A).fill(4)
for(const {name,l,t,w,h,bytes} of Object.values(parts).sort((a,b)=>b.h-a.h)){
 let x=0,y=A
 for(let left=4;left<=A-w-4;left++){
  let floor=0
  for(let i=left-4;i<left+w+4;i++)floor=Math.max(floor,sky[i])
  if(floor<y){y=floor;x=left}
 }
 if(y+h+4>A)throw Error('atlas overflow')
 sky.fill(y+h+8,x-4,x+w+4)
 rects[name]=[x,y,w,h];origin[name]=[l,t]
 for(let row=0;row<h;row++)bytes.copy(atlas,((y+row)*A+x)*4,row*w*4,(row+1)*w*4)
 await sharp(bytes,{raw:{width:w,height:h,channels:4}}).png().toFile(dir+'/parts/'+name+'.png')
}
const hash=b=>createHash('sha256').update(b).digest('hex')
const spec={size:A,source:N,sha256:hash(data),order:baseOrder,joints,origin,rects}
fs.writeFileSync(dir+'/registration.json',JSON.stringify(spec,null,2))
await sharp(atlas,{raw:{width:A,height:A,channels:4}}).png().toFile('assets/courier-form.png')
const check=Buffer.alloc(data.length)
for(const name of spec.order){
 const [l,t]=origin[name],[,,w,h]=rects[name]
 const bytes=await sharp(dir+'/parts/'+name+'.png').raw().toBuffer()
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const v=bytes.readUInt32LE((y*w+x)*4)
  if(v)check.writeUInt32LE(v,((t+y)*N+l+x)*4)
 }
}
if(!check.equals(data))throw Error('Non-lossless reassembly')
await sharp(check,{raw}).png().toFile(dir+'/reassembled.png')
console.log('Exact RGBA match',spec.sha256,rects)
