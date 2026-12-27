import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{l as t,t as n}from"./src-DaIFfYyT.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h;function g(){return(g=e((()=>{n(),a(),o=r(),{expect:s,fn:c,userEvent:l,waitFor:u,within:d}=__STORYBOOK_MODULE_TEST__,f={title:`Product/Primitives/SegmentedControl`,component:t,args:{ariaLabel:`Edit tool`,options:[{value:`pencil`,label:`Pencil`},{value:`eraser`,label:`Eraser`},{value:`stamp`,label:`Stamp`,disabled:!0}],selectedValue:`pencil`,onChange:c()},render:i(function(e,n){return(0,o.jsx)(t,{...e,onChange:t=>{e.onChange(t),n({selectedValue:t})}})})},p={},m={play:async({canvasElement:e})=>{let t=d(e);await l.click(t.getByRole(`button`,{name:`Eraser`})),await u(async()=>{await s(t.getByRole(`button`,{name:`Eraser`})).toHaveAttribute(`aria-pressed`,`true`)}),await s(t.getByRole(`button`,{name:`Stamp`})).toBeDisabled()}},h=[`Default`,`SelectTool`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: 'Eraser'
    }));
    await waitFor(async (): Promise<void> => {
      await expect(canvas.getByRole('button', {
        name: 'Eraser'
      })).toHaveAttribute('aria-pressed', 'true');
    });
    await expect(canvas.getByRole('button', {
      name: 'Stamp'
    })).toBeDisabled();
  }
}`,...m.parameters?.docs?.source}}}})))()}g();export{p as Default,m as SelectTool,h as __namedExportsOrder,f as default};