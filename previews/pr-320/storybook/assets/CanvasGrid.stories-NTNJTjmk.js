import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{M as n,j as r,t as i}from"./src-B5u5Poek.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{i as o,t as s}from"./src-DYvAoVOI.js";import{o as c,r as l}from"./createLucideIcon-CzaSiPRY.js";import{n as u,t as d}from"./withLiveArgs-kX_w5kA8.js";var f,p,m,h,g,_,v,y,b,x,S,C;function w(){return(w=e((()=>{l(),i(),s(),f=t(),d(),p=a(),{expect:m,fireEvent:h,fn:g,waitFor:_}=__STORYBOOK_MODULE_TEST__,v={title:`Product/Grid/CanvasGrid`,component:o,args:{grid:c,gridSize:20,cellSize:16,palette:n(r),isEditMode:!1,activeEditTool:`pencil`,onCellPaint:g(),onHoverCoordinateChange:g()},argTypes:{cellSize:{control:{type:`range`,min:4,max:32,step:2}},activeEditTool:{control:`select`,options:[`pencil`,`eraser`]}},render:u(function(e,t){let n=(0,f.useRef)(e.grid);return(0,f.useEffect)(()=>{n.current=e.grid},[e.grid]),(0,p.jsx)(`div`,{className:`storybook-grid`,children:(0,p.jsx)(o,{...e,onCellPaint:(r,i)=>{e.onCellPaint?.(r,i);let a={...n.current};i===null?delete a[r]:a[r]=i,n.current=a,t({grid:a})}})})})},y={},b={args:{grid:{}}},x={args:{isEditMode:!0},play:async({canvasElement:e,args:t})=>{let n=e.querySelector(`canvas`);if(!n)throw Error(`Editable grid canvas is missing.`);let r=n.getContext(`2d`);if(!r)throw Error(`Editable grid canvas context is unavailable.`);let i=t.cellSize+1,a=Math.floor(t.cellSize/2),o=t.activeDrawColor??`#22c55e`,s=[Number.parseInt(o.slice(1,3),16),Number.parseInt(o.slice(3,5),16),Number.parseInt(o.slice(5,7),16),255];await _(async()=>{await m(n.width).toBeGreaterThan(i*2)});let c=n.getBoundingClientRect(),l={clientX:c.left+a,clientY:c.top+a,button:0},u={...l,clientX:l.clientX+i};h.mouseDown(n,l),h.mouseMove(n,u),h.mouseUp(n,u),h.mouseOut(n,{relatedTarget:n.ownerDocument.body}),await _(async()=>{await m(Array.from(r.getImageData(a,a,1,1).data)).toStrictEqual(s),await m(Array.from(r.getImageData(a+i,a,1,1).data)).toStrictEqual(s)})}},S={globals:{theme:`dark`}},C=[`Default`,`Empty`,`Editable`,`Dark`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    grid: {}
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    isEditMode: true
  },
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const canvas = canvasElement.querySelector('canvas');
    if (!canvas) throw new Error('Editable grid canvas is missing.');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Editable grid canvas context is unavailable.');
    const stride = args.cellSize + 1;
    const inset = Math.floor(args.cellSize / 2);
    const color = args.activeDrawColor ?? DEFAULT_LIVE_CELL_COLOR;
    const expected = [Number.parseInt(color.slice(1, 3), 16), Number.parseInt(color.slice(3, 5), 16), Number.parseInt(color.slice(5, 7), 16), 255];
    await waitFor(async (): Promise<void> => {
      await expect(canvas.width).toBeGreaterThan(stride * 2);
    });
    const bounds = canvas.getBoundingClientRect();
    const firstCell = {
      clientX: bounds.left + inset,
      clientY: bounds.top + inset,
      button: 0
    };
    const secondCell = {
      ...firstCell,
      clientX: firstCell.clientX + stride
    };
    fireEvent.mouseDown(canvas, firstCell);
    fireEvent.mouseMove(canvas, secondCell);
    fireEvent.mouseUp(canvas, secondCell);
    fireEvent.mouseOut(canvas, {
      relatedTarget: canvas.ownerDocument.body
    });
    await waitFor(async (): Promise<void> => {
      await expect(Array.from(context.getImageData(inset, inset, 1, 1).data)).toStrictEqual(expected);
      await expect(Array.from(context.getImageData(inset + stride, inset, 1, 1).data)).toStrictEqual(expected);
    });
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  globals: {
    theme: 'dark'
  }
}`,...S.parameters?.docs?.source}}}})))()}w();export{S as Dark,y as Default,x as Editable,b as Empty,C as __namedExportsOrder,v as default};