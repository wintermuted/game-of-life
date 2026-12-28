import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./jsx-runtime-MKhVqBIO.js";import{t as n,u as r}from"./src-DUuXIFvQ.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{n(),a(),o=t(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Forms/BoardDetailsForm`,component:r,parameters:{docs:{description:{component:`Full board metadata form: name, category, description, tags, and visibility. The host owns save/edit mode, the dialog title, and persistence.`}}},args:{values:{name:`My glider`,category:`Spaceships`,description:`A diagonal spaceship.`,tags:`small, moving`,visibility:`public`},categoryOptions:[`Spaceships`,`Oscillators`,`Still lifes`],onChange:c(),onSubmit:c(),onCancel:c()},render:i(function(e,t){return(0,o.jsx)(`div`,{className:`wm-modal-panel`,children:(0,o.jsx)(r,{...e,onChange:n=>{e.onChange(n),t({values:n})}})})})},f={},p={args:{values:{...d.args.values,visibility:`private`}}},m={args:{values:{...d.args.values,name:``,category:``}}},h={globals:{locale:`es`}},g={args:{values:{...d.args.values,name:``,category:``}},play:async({canvasElement:e,args:t})=>{let n=u(e),r=n.getByRole(`button`,{name:`Save board`});await s(r).toBeDisabled(),await l.type(n.getByRole(`textbox`,{name:`Pattern name`}),`New spaceship`),await l.selectOptions(n.getByRole(`combobox`),`Spaceships`),await s(r).toBeEnabled(),await l.click(r),await s(t.onSubmit).toHaveBeenCalledOnce()}},_=[`Public`,`Private`,`MissingRequiredFields`,`Spanish`,`CompleteAndSave`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    values: {
      ...meta.args.values,
      visibility: 'private'
    }
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    values: {
      ...meta.args.values,
      name: '',
      category: ''
    }
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  globals: {
    locale: 'es'
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    values: {
      ...meta.args.values,
      name: '',
      category: ''
    }
  },
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const canvas = within(canvasElement);
    const save = canvas.getByRole('button', {
      name: 'Save board'
    });
    await expect(save).toBeDisabled();
    await userEvent.type(canvas.getByRole('textbox', {
      name: 'Pattern name'
    }), 'New spaceship');
    await userEvent.selectOptions(canvas.getByRole('combobox'), 'Spaceships');
    await expect(save).toBeEnabled();
    await userEvent.click(save);
    await expect(args.onSubmit).toHaveBeenCalledOnce();
  }
}`,...g.parameters?.docs?.source}}}})))()}v();export{g as CompleteAndSave,m as MissingRequiredFields,p as Private,f as Public,h as Spanish,_ as __namedExportsOrder,d as default};