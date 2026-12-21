import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{f as t,t as n}from"./src-fPBCH5AQ.js";import{p as r}from"./iframe-C0d38LGI.js";import{n as i,t as a}from"./withLiveArgs-Dk6s-IOD.js";var o,s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{n(),a(),o=r(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Forms/BoardNameForm`,component:t,parameters:{docs:{description:{component:`Full product form for renaming or forking a board. The host owns its modal, submission, and persistence; this is not an input primitive.`}}},args:{name:`Glider`,mode:`rename`,onNameChange:c(),onSubmit:c(),onCancel:c()},render:i(function(e,n){return(0,o.jsx)(`div`,{className:`wm-modal-panel`,children:(0,o.jsx)(t,{...e,onNameChange:t=>{e.onNameChange(t),n({name:t})}})})})},f={},p={args:{mode:`fork`,name:`Glider (fork)`}},m={globals:{locale:`es`}},h={play:async({canvasElement:e,args:t})=>{let n=u(e).getByRole(`textbox`);await l.clear(n),await l.type(n,`My glider{Enter}`),await s(t.onSubmit).toHaveBeenCalledOnce()}},g=[`Rename`,`Fork`,`Spanish`,`SubmitWithEnter`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    mode: 'fork',
    name: 'Glider (fork)'
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  globals: {
    locale: 'es'
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const input = within(canvasElement).getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'My glider{Enter}');
    await expect(args.onSubmit).toHaveBeenCalledOnce();
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{p as Fork,f as Rename,m as Spanish,h as SubmitWithEnter,g as __namedExportsOrder,d as default};