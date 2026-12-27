import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{o as t,t as n}from"./src-CwKmqCO1.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{n(),a(),o=r(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Compositions/Controls/CellDataInspector`,component:t,parameters:{docs:{description:{component:`Product diagnostics composition for cell colors and coordinate actions. The host owns clipboard operations, copy-feedback timing, and viewport movement.`}}},args:{entries:[[`0,0`,`#22c55e`],[`1,0`,`#ef4444`]],copied:!1,onCopy:c(),onCoordinateSelect:c()},render:i(function(e,n){return(0,o.jsx)(`div`,{className:`diagnostics-panel`,children:(0,o.jsx)(t,{...e,onCopy:()=>{e.onCopy(),n({copied:!0})}})})})},f={},p={args:{entries:[]}},m={args:{copied:!0}},h={play:async({canvasElement:e,args:t})=>{let n=u(e);await l.click(n.getByRole(`button`,{name:`"0,0"`})),await s(t.onCoordinateSelect).toHaveBeenCalledWith(`0,0`),await l.click(n.getByRole(`button`,{name:`Copy`})),await s(n.getByRole(`button`,{name:`Copied!`})).toBeInTheDocument()}},g=[`Populated`,`Empty`,`Copied`,`CopyAndSelect`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    entries: []
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    copied: true
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: '"0,0"'
    }));
    await expect(args.onCoordinateSelect).toHaveBeenCalledWith('0,0');
    await userEvent.click(canvas.getByRole('button', {
      name: 'Copy'
    }));
    await expect(canvas.getByRole('button', {
      name: 'Copied!'
    })).toBeInTheDocument();
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{m as Copied,h as CopyAndSelect,p as Empty,f as Populated,g as __namedExportsOrder,d as default};