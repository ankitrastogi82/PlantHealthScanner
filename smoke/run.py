import re,subprocess,time,sys
def adb(*a): return subprocess.run(['adb',*a],capture_output=True,text=True).stdout
n=0
def shot(name):
    open(f'shots/{name}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)
def dump():
    adb('shell','uiautomator','dump','/sdcard/u.xml'); return adb('shell','cat','/sdcard/u.xml')
def find(pat,t=60,scroll=False):
    end=time.time()+t
    while time.time()<end:
        x=dump()
        if "responding" in x:
            m=re.search(r'text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
            if m:
                a=list(map(int,m.groups())); adb('shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)); time.sleep(3); continue
        for m in re.finditer(r'<node [^>]*>',x):
            s=m.group(0)
            if re.search(r'(text|content-desc)="[^"]*('+pat+')',s):
                a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s).groups()))
                if a[3]>a[1]: return (a[0]+a[2])//2,(a[1]+a[3])//2
        if scroll: adb('shell','input','swipe','500','1500','500','700','300')
        time.sleep(1)
    shot('FAIL'); print('NOT FOUND',pat); print(re.findall(r'(?:text|content-desc)="([^"]+)"',dump())); sys.exit(1)
def tap(pat,**k):
    p=find(pat,**k); adb('shell','input','tap',*map(str,p)); print('tapped',pat,flush=True)
adb('shell','settings','put','global','hide_error_dialogs','1');adb('shell','am','force-stop','com.google.android.apps.nexuslauncher');time.sleep(25)
adb('push','smoke/leaf.jpg','/sdcard/Pictures/leaf.jpg')
print(adb('shell','content','call','--uri','content://media/','--method','scan_volume','--arg','external_primary'));time.sleep(4);print(adb('shell','content','query','--uri','content://media/external/images/media','--projection','_data'))
adb('shell','monkey','-p','com.ankitrastogi82.planthealthscanner','1')
find('Your past scans will show up here',t=90);shot('1home');print('home + server ok',flush=True)
tap('Choose from gallery');time.sleep(5);shot('2picker')
tap('Photo taken|Media item|leaf.jpg|Photo ',t=40);time.sleep(3)
tap('Check this plant');find('Sample report');shot('3report');print('scan ok',flush=True)
tap('Share as a picture',scroll=True);time.sleep(6);shot('4sharepic')
top=adb('shell','dumpsys','activity','activities');print('chooser' , re.findall(r'topResumedActivity.*',top));adb('shell','input','keyevent','4');time.sleep(3)
tap('Share as a text file',scroll=True);time.sleep(6);shot('5sharetxt');print(re.findall(r'topResumedActivity.*',adb('shell','dumpsys','activity','activities')));adb('shell','input','keyevent','4');time.sleep(3)
tap('Share on WhatsApp',scroll=True);time.sleep(6);shot('6wa');print(re.findall(r'topResumedActivity.*',adb('shell','dumpsys','activity','activities')));adb('shell','input','keyevent','4');time.sleep(2)
adb('shell','am','force-stop','com.ankitrastogi82.planthealthscanner');adb('shell','monkey','-p','com.ankitrastogi82.planthealthscanner','1')
find('Sample plant');shot('7history');print('history survives restart',flush=True)
tap('Take a photo');time.sleep(6);shot('8camera');print(re.findall(r'topResumedActivity.*',adb('shell','dumpsys','activity','activities')))
print('ALL DONE')
