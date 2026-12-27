import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{c as t,t as n}from"./src-BYdNGMzR.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{n as i,t as a}from"./src-BhkyPd1I.js";import{n as o,t as s}from"./withLiveArgs-kX_w5kA8.js";var c,l,u,d,f,p,m,h;function g(){return(g=e((()=>{a(),n(),s(),c=r(),{fn:l}=__STORYBOOK_MODULE_TEST__,u={title:`Product/Grid/GridMinimap`,component:i,args:{gameStatus:{"0,0":`#22c55e`,"1,0":`#22c55e`,"20,20":`#3b82f6`},viewportMetrics:{columns:30,rows:20,offsetX:0,offsetY:0},cellSize:10,minCellSize:2,maxCellSize:24,isBoardMaximized:!1,handlePanUp:l(),handlePanDown:l(),handlePanLeft:l(),handlePanRight:l(),handleCenter:l(),handleZoomIn:l(),handleZoomOut:l(),panViewportToWorldCoordinate:l(),toggleBoardMaximized:l()},render:o(function(e,n){let{mode:r}=t();return(0,c.jsx)(`div`,{className:`grid-stage storybook-grid`,"data-theme-mode":r,children:(0,c.jsx)(i,{...e,handleZoomIn:()=>{e.handleZoomIn(),n({cellSize:Math.min(e.maxCellSize,e.cellSize+1)})},handleZoomOut:()=>{e.handleZoomOut(),n({cellSize:Math.max(e.minCellSize,e.cellSize-1)})},toggleBoardMaximized:()=>{e.toggleBoardMaximized?.(),n({isBoardMaximized:!e.isBoardMaximized})}})})})},d={},f={args:{gameStatus:{}}},p={args:{cellSize:24}},m={args:{isBoardMaximized:!0}},h=[`Default`,`EmptyBoard`,`ZoomLimit`,`Maximized`],d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    gameStatus: {}
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    cellSize: 24
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    isBoardMaximized: true
  }
}`,...m.parameters?.docs?.source}}}})))()}g();export{d as Default,f as EmptyBoard,m as Maximized,p as ZoomLimit,h as __namedExportsOrder,u as default};