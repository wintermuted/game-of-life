import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{c as t,t as n}from"./src-DaIFfYyT.js";import{m as r,t as i}from"./src-DDcCjDC_.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{o,r as s}from"./createLucideIcon-CFGxTLJ1.js";import{n as c,t as l}from"./withLiveArgs-kX_w5kA8.js";import{i as u,r as d,t as f}from"./src-CrmQlsMm.js";var p,m,h,g,_,v,y,b;function x(){return(x=e((()=>{i(),n(),s(),f(),l(),p=a(),{fn:m}=__STORYBOOK_MODULE_TEST__,h={title:`Product/Controls/StampPicker`,component:r,args:{selectedPaletteId:`classic`,activeEditTool:`stamp`,stampRotation:0,stampPattern:null,stampPreviewPattern:null,stampPatternName:``,searchQuery:``,selectedCategory:`all`,onSearchQueryChange:m(),onCategoryChange:m(),onEditToolChange:m(),onStampPatternSelect:m(),onRotateStamp:m()},render:c(function(e,n){let{mode:i}=t();return(0,p.jsx)(`div`,{className:`grid-stage storybook-grid`,"data-theme-mode":i,children:(0,p.jsx)(r,{...e,stampPreviewPattern:e.stampPreviewPattern?d(e.stampPreviewPattern,e.stampRotation??0):e.stampPreviewPattern,onSearchQueryChange:t=>{e.onSearchQueryChange?.(t),n({searchQuery:t})},onCategoryChange:t=>{e.onCategoryChange?.(t),n({selectedCategory:t})},onStampPatternSelect:t=>{e.onStampPatternSelect?.(t),n({stampPattern:t,stampPreviewPattern:t})},onRotateStamp:()=>{e.onRotateStamp?.(),n({stampRotation:u(e.stampRotation??0)})}})})})},g={},_={args:{stampPattern:o,stampPreviewPattern:o,stampPatternName:`Glider`}},v={args:{searchQuery:`no-such-pattern`}},y={args:{stampPattern:o,stampPreviewPattern:o,stampPatternName:`Glider`,stampRotation:90}},b=[`Default`,`Selected`,`EmptySearch`,`Rotated`],g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    stampPattern: glider,
    stampPreviewPattern: glider,
    stampPatternName: 'Glider'
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    searchQuery: 'no-such-pattern'
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    stampPattern: glider,
    stampPreviewPattern: glider,
    stampPatternName: 'Glider',
    stampRotation: 90
  }
}`,...y.parameters?.docs?.source}}}})))()}x();export{g as Default,v as EmptySearch,y as Rotated,_ as Selected,b as __namedExportsOrder,h as default};