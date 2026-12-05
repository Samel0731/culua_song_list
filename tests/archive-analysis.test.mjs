import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backfillBacklog} from '../utils/archive/analysis.mjs';

test('backfillBacklog counts backfilled streams by bucket; capped and finished scans only in total',()=>{
  const hidden=over=>({listed:false,retry_requested:false,scan_cursor:null,scan_count:0,scan_complete:false,scan_status:'pending',...over});
  const streams=[
    hidden({retry_requested:true}),
    hidden({scan_cursor:'next',scan_count:300}),
    hidden({scan_status:'comments_disabled'}),
    hidden({scan_status:'error'}),
    hidden({scan_cursor:'next',scan_count:1000}),
    hidden({scan_complete:true,scan_status:'ready',scan_count:120}),
    {listed:true,retry_requested:true},{listed:null,retry_requested:true},
  ];
  assert.deepEqual(backfillBacklog(streams),{waiting:2,commentsDisabled:1,stopped:1,total:6});
  assert.deepEqual(backfillBacklog([]),{waiting:0,commentsDisabled:0,stopped:0,total:0});
});
