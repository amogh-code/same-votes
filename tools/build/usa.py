"""Reads the Federal Election Commission sheet: state, electors, electors for Trump and Harris, votes for each, best other candidate, all votes."""
import openpyxl, json, sys
wb=openpyxl.load_workbook(sys.argv[1],data_only=True); ws=wb.worksheets[0]
R=list(ws.iter_rows(values_only=True)); h=R[0]; it=h.index('TRUMP'); ih=h.index('HARRIS')
out=[]
for r in R[1:]:
    s=str(r[0]).strip().rstrip('*')
    if len(s)==2:
        others=max([x for i,x in enumerate(r[4:-2],4) if i not in(it,ih) and isinstance(x,(int,float))] or [0])
        out.append([s,int(r[1]),int(r[2] or 0),int(r[3] or 0),int(r[it]),int(r[ih]),int(others),int(r[-1])])
print(json.dumps(out))
