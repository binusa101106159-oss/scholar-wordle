"""Build the semantic Fitness for Work reader from the supplied source PDF."""
import argparse
from native_import import build,diagnostics
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('--diagnostics',action='store_true')
    args=parser.parse_args()
    diagnostics(args.source)if args.diagnostics else build(args.source)
