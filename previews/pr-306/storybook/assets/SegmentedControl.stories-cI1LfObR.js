import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{h as t,l as n,n as r}from"./iframe-Cz5Iui6c.js";import{n as i,t as a}from"./withLiveArgs-DE9Yst2J.js";var o,s,c,l,u,d,f,p,m,h;function g(){return(g=e((()=>{r(),a(),o=t(),{expect:s,fn:c,userEvent:l,waitFor:u,within:d}=__STORYBOOK_MODULE_TEST__,f={title:`Product/Primitives/SegmentedControl`,component:n,args:{ariaLabel:`Edit tool`,options:[{value:`pencil`,label:`Pencil`},{value:`eraser`,label:`Eraser`},{value:`stamp`,label:`Stamp`,disabled:!0}],selectedValue:`pencil`,onChange:c()},render:i(function(e,t){return(0,o.jsx)(n,{...e,onChange:n=>{e.onChange(n),t({selectedValue:n})}})})},p={},m={play:async({canvasElement:e})=>{let t=d(e);await l.click(t.getByRole(`button`,{name:`Eraser`})),await u(async()=>{await s(t.getByRole(`button`,{name:`Eraser`})).toHaveAttribute(`aria-pressed`,`true`)}),await s(t.getByRole(`button`,{name:`Stamp`})).toBeDisabled()}},h=[`Default`,`SelectTool`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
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