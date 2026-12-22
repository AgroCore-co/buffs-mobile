import { mapaPiquetesHtml } from '../mapaPiquetesHtml';

it('nome de piquete não consegue fechar o script nem quebrar a página', () => {
  const html = mapaPiquetesHtml([{ id: 'a', nome: `D'água </script><b>"x"`, coords: [[1, 2], [3, 4], [5, 6]] }], 'a', 'IZ-1');
  expect(html).not.toContain('</script><b>');
  const corpo = html.slice(html.indexOf('<div id="map">')).match(/<script>([\s\S]*?)<\/script>/)![1];
  expect(() => new Function(corpo)).not.toThrow();
});
