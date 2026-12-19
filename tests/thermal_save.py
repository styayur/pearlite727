"""Check the saved simulation at click time while the live clock keeps running."""


def save_kinetics(page, *ids):
    button = page.get_by_role('button', name='保存到浏览器', exact=True)
    button.evaluate("""(button, ids) => {
        button.addEventListener('click', () => {
            window.atSave = ids.map(id => structuredClone(
                inspection.world.scene.items.find(item => item.id === id).kinetics
            ));
        }, {capture: true, once: true});
    }""", list(ids))
    button.click()
    page.get_by_text('现场已保存并验证', exact=True).wait_for()
    recorded = page.evaluate("""async ids => {
        const {load} = await import('./browser-save.js');
        const stored = await load();
        return ids.map(id => stored.items.find(item => item.id === id).kinetics);
    }""", list(ids))
    assert recorded == page.evaluate('window.atSave'), 'saved kinetics differ from the click snapshot'
    return recorded
