"""Exercise the exact filesystem-retirement block on disposable files only."""
import ast,hashlib,tempfile,unittest
from contextlib import suppress
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Cleanup(unittest.TestCase):
 def test_known_files_only_and_preserve_custom_or_escaping_paths(self):
  tree=ast.parse((ROOT/'scripts/prepare-client.py').read_text('utf8'))
  positions=[i for i,n in enumerate(tree.body) if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='empty_candidates' for t in n.targets)]
  self.assertEqual(len(positions),1,'Safe retirement block missing')
  code=compile(ast.Module(body=tree.body[positions[0]:-1],type_ignores=[]),str(ROOT/'scripts/prepare-client.py'),'exec')
  with tempfile.TemporaryDirectory(prefix='coffee-cleanup-') as folder:
   base=Path(folder);project=base/'project';(project/'scripts').mkdir(parents=True);(project/'public').mkdir();(project/'public/empty').mkdir()
   (project/'public/obsolete.txt').write_bytes(b'old\r\n');(project/'public/custom.txt').write_bytes(b'custom');(project/'public/empty/obsolete.bin').write_bytes(b'\x00\x01');(base/'outside.txt').write_bytes(b'old\n')
   h=hashlib.sha256(b'old\n').hexdigest();binary=hashlib.sha256(b'\x00\x01').hexdigest()
   (project/'scripts/obsolete-files.sha256').write_text(f'{h} T public/obsolete.txt\n{h} T public/custom.txt\n{binary} B public/empty/obsolete.bin\n{h} T ../outside.txt\n','utf8')
   exec(code,{'ROOT':project,'hashlib':hashlib,'suppress':suppress})
   self.assertFalse((project/'public/obsolete.txt').exists());self.assertFalse((project/'public/empty').exists());self.assertEqual((project/'public/custom.txt').read_bytes(),b'custom');self.assertEqual((base/'outside.txt').read_bytes(),b'old\n');self.assertTrue((project/'scripts').exists())
if __name__=='__main__':unittest.main(verbosity=2)
