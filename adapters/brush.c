/* libmypaint, tile-based source-space pressure brush. Input is validated again
   here to bound the native worker. stdout is unpremultiplied RGBA8. */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <mypaint-brush.h>
#include <mypaint-fixed-tiled-surface.h>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
int main(void) {
#ifdef _WIN32
 _setmode(_fileno(stdout),_O_BINARY);
#endif
 int w,h,n;
 float size,H,S,V;
 if(scanf("%d%d%d%f%f%f%f",&w,&h,&n,&size,&H,&S,&V)!=7||w<1||w>4096||h<1||h>4096||n<1||n>30000||!(size>=.5&&size<=150))return 2;
 int W=(w+63)/64*64, R=(h+63)/64*64;
 MyPaintFixedTiledSurface *f=mypaint_fixed_tiled_surface_new(W,R);
 MyPaintSurface *s=mypaint_fixed_tiled_surface_interface(f);
 for(int ty=0;ty<R/64;ty++)for(int tx=0;tx<W/64;tx++){
  MyPaintTileRequest tile;
  mypaint_tile_request_init(&tile,0,tx,ty,0);
  mypaint_tiled_surface_tile_request_start((MyPaintTiledSurface*)s,&tile);
  memset(tile.buffer,0,sizeof(guint16)*64*64*4);
  mypaint_tiled_surface_tile_request_end((MyPaintTiledSurface*)s,&tile);
 }
 MyPaintBrush *b=mypaint_brush_new();
 mypaint_brush_from_defaults(b);
 mypaint_brush_set_base_value(b,MYPAINT_BRUSH_SETTING_RADIUS_LOGARITHMIC,logf(size));
 mypaint_brush_set_base_value(b,MYPAINT_BRUSH_SETTING_HARDNESS,.84f);
 mypaint_brush_set_base_value(b,MYPAINT_BRUSH_SETTING_COLOR_H,H);
 mypaint_brush_set_base_value(b,MYPAINT_BRUSH_SETTING_COLOR_S,S);
 mypaint_brush_set_base_value(b,MYPAINT_BRUSH_SETTING_COLOR_V,V);
 mypaint_brush_new_stroke(b);
 mypaint_surface_begin_atomic(s);
 for(int i=0;i<n;i++){
  float x,y,p;
  if(scanf("%f%f%f",&x,&y,&p)!=3||!(x>=0&&y>=0&&x<=w&&y<=h&&p>=0&&p<=1))return 3;
  if(!i)mypaint_brush_stroke_to(b,s,x,y,0,0,0,1);
  mypaint_brush_stroke_to(b,s,x,y,p,0,0,.012);
  if(n==1)mypaint_brush_stroke_to(b,s,x+.3,y+.3,p,0,0,.015);
 }
 MyPaintRectangle r;
 mypaint_surface_end_atomic(s,&r);
 unsigned char *out=calloc((size_t)w*h,4);
 for(int ty=0;ty<R/64;ty++)for(int tx=0;tx<W/64;tx++){
  MyPaintTileRequest tr;
  mypaint_tile_request_init(&tr,0,tx,ty,1);
  mypaint_tiled_surface_tile_request_start((MyPaintTiledSurface*)s,&tr);
  if(tr.buffer)for(int j=0;j<64&&ty*64+j<h;j++)for(int i=0;i<64&&tx*64+i<w;i++){
   guint16 *p=tr.buffer+(j*64+i)*4;
   unsigned char *dst=out+((ty*64+j)*w+tx*64+i)*4;
   if(p[3]){for(int c=0;c<3;c++)dst[c]=(unsigned char)fmin(255,p[c]*255.0/p[3]);dst[3]=(unsigned char)fmin(255,p[3]*255.0/32768);}
  }
  mypaint_tiled_surface_tile_request_end((MyPaintTiledSurface*)s,&tr);
 }
 fwrite(out,4,(size_t)w*h,stdout);free(out);
 mypaint_brush_unref(b);mypaint_surface_unref(s);
 return 0;
}
