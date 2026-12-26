// SPDX-License-Identifier: MPL-2.0
'use strict';
// Long construction and march tests exercise the actual hourly Worker loop.
// Only its monotonic wall clock is sped up. The UI and production clock are untouched.
module.exports=page=>page.on('worker',worker=>worker.evaluate(()=>{
  const now=performance.now.bind(performance);
  performance.now=()=>now()*24;
}));
